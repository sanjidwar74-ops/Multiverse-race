using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace MultiverseGP.Core
{
    public enum TrophyTier { Bronze, Silver, Gold, Platinum }
    public enum TrophyCategory { Campaign, Flawless, Flight, Arena }

    [Serializable]
    public class TrophyDefinition
    {
        public string Id;
        public string Title;
        public string Description;
        public TrophyCategory Category;
        public TrophyTier Tier;
        public float Target;
        public string Unit;
    }

    [Serializable]
    public class TrophyStats
    {
        public float BestAirTimeSec;
        public float TotalAirTimeSec;
        public float BestAltitudeM;
        public float BestSpeedKmh;
        public int TotalWins;
        public int ZeroDamageWins;
        public int PodiumWins;
        public int BestArenaCombo;
        public int TotalArenaFlips;
        public int TotalHitsScored;
        public float TotalDriftSec;
        public List<int> CompletedLevels = new List<int>();
        public List<int> ZeroDamageLevels = new List<int>();
        public List<string> UsedHeroes = new List<string>();
    }

    [Serializable]
    public class TrophyUnlockEntry
    {
        public string Id;
        public long UnlockedAtUnixMs;
    }

    [Serializable]
    public class TrophySaveData
    {
        public int Version = 1;
        public TrophyStats Stats = new TrophyStats();
        public List<TrophyUnlockEntry> Unlocked = new List<TrophyUnlockEntry>();
    }

    /// <summary>
    /// Native Unity persistent Trophy Room manager mirroring all 16 milestones
    /// from the web build, saved locally to Application.persistentDataPath.
    /// </summary>
    public class TrophyRoomManager : MonoBehaviour
    {
        public static TrophyRoomManager Instance { get; private set; }

        public event Action<TrophyDefinition> OnTrophyUnlocked;
        public event Action OnStatsUpdated;

        private string SavePath => Path.Combine(Application.persistentDataPath, "trophy_room_v1.json");
        public TrophySaveData Data { get; private set; } = new TrophySaveData();

        private bool _runDamageTaken;
        private float _runAirStreakSec;
        private float _flushTimer;

        public static readonly TrophyDefinition[] Definitions = new[]
        {
            new TrophyDefinition { Id = "first_finish", Title = "First Breach", Description = "Complete any chapter from Earth-1 toward Earth-2.", Category = TrophyCategory.Campaign, Tier = TrophyTier.Bronze, Target = 1 },
            new TrophyDefinition { Id = "zero_damage_run", Title = "Untouchable", Description = "Finish any racing or arena chapter with zero damage taken.", Category = TrophyCategory.Flawless, Tier = TrophyTier.Silver, Target = 1 },
            new TrophyDefinition { Id = "zero_damage_trio", Title = "Surgical Line", Description = "Earn zero-damage finishes on 3 different chapters.", Category = TrophyCategory.Flawless, Tier = TrophyTier.Gold, Target = 3 },
            new TrophyDefinition { Id = "zero_damage_act", Title = "Glass Shield", Description = "Clear every chapter of any single Act with zero damage.", Category = TrophyCategory.Flawless, Tier = TrophyTier.Platinum, Target = 1 },
            new TrophyDefinition { Id = "air_time_10", Title = "Airborne Rookie", Description = "Stay continuously airborne for 10 seconds in flight or jumps.", Category = TrophyCategory.Flight, Tier = TrophyTier.Bronze, Target = 10, Unit = "s" },
            new TrophyDefinition { Id = "air_time_30", Title = "Cloud Surfer", Description = "Hold a single airborne streak for 30 seconds.", Category = TrophyCategory.Flight, Tier = TrophyTier.Silver, Target = 30, Unit = "s" },
            new TrophyDefinition { Id = "air_time_total_120", Title = "Stratosphere Veteran", Description = "Accumulate 120 seconds of total air time across runs.", Category = TrophyCategory.Flight, Tier = TrophyTier.Gold, Target = 120, Unit = "s" },
            new TrophyDefinition { Id = "max_altitude_55", Title = "Apex Ceiling", Description = "Climb to 55 meters or higher in flight mode.", Category = TrophyCategory.Flight, Tier = TrophyTier.Silver, Target = 55, Unit = "m" },
            new TrophyDefinition { Id = "speed_240", Title = "Mach Chaser", Description = "Reach 240 km/h in any chapter.", Category = TrophyCategory.Flight, Tier = TrophyTier.Silver, Target = 240, Unit = " km/h" },
            new TrophyDefinition { Id = "arena_flip_5", Title = "Acrobatic Duelist", Description = "Pull off 5 flips inside showdown arenas.", Category = TrophyCategory.Arena, Tier = TrophyTier.Bronze, Target = 5 },
            new TrophyDefinition { Id = "arena_combo_8", Title = "Chain Striker", Description = "Reach an 8x hit combo in a face-to-face showdown.", Category = TrophyCategory.Arena, Tier = TrophyTier.Silver, Target = 8 },
            new TrophyDefinition { Id = "arena_flawless", Title = "Apex Brawler", Description = "Win an arena showdown chapter with zero HP damage taken.", Category = TrophyCategory.Arena, Tier = TrophyTier.Gold, Target = 1 },
            new TrophyDefinition { Id = "sharpshooter_25", Title = "Deadeye Pilot", Description = "Land 25 gunfire or missile hits on rivals.", Category = TrophyCategory.Campaign, Tier = TrophyTier.Silver, Target = 25 },
            new TrophyDefinition { Id = "act_one_clear", Title = "Hudson Survivor", Description = "Complete all 7 chapters of Act I (Manhattan Flood).", Category = TrophyCategory.Campaign, Tier = TrophyTier.Bronze, Target = 7 },
            new TrophyDefinition { Id = "act_five_clear", Title = "Polar Hydro-Master", Description = "Complete all 7 chapters of Act V (Arctic Hydro-Run).", Category = TrophyCategory.Campaign, Tier = TrophyTier.Gold, Target = 7 },
            new TrophyDefinition { Id = "earth2_champion", Title = "Earth-2 Champion", Description = "Complete the finale chapter (Level 50).", Category = TrophyCategory.Campaign, Tier = TrophyTier.Platinum, Target = 1 },
        };

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            DontDestroyOnLoad(gameObject);
            Load();
        }

        public void BeginRun()
        {
            _runDamageTaken = false;
            _runAirStreakSec = 0f;
        }

        public void RecordDamage() => _runDamageTaken = true;

        public void RecordHitScored()
        {
            Data.Stats.TotalHitsScored++;
            Evaluate(false);
        }

        public void RecordArenaFlip()
        {
            Data.Stats.TotalArenaFlips++;
            Evaluate(true);
        }

        public void RecordArenaCombo(int combo)
        {
            if (combo > Data.Stats.BestArenaCombo)
            {
                Data.Stats.BestArenaCombo = combo;
                Evaluate(false);
            }
        }

        public void RecordFrameTelemetry(float dt, float speedKmh, float altitudeM, bool isAirborne, bool isDrifting)
        {
            if (speedKmh > Data.Stats.BestSpeedKmh) Data.Stats.BestSpeedKmh = speedKmh;
            if (altitudeM > Data.Stats.BestAltitudeM) Data.Stats.BestAltitudeM = altitudeM;
            if (isDrifting) Data.Stats.TotalDriftSec += dt;

            if (isAirborne)
            {
                _runAirStreakSec += dt;
                Data.Stats.TotalAirTimeSec += dt;
                if (_runAirStreakSec > Data.Stats.BestAirTimeSec)
                    Data.Stats.BestAirTimeSec = _runAirStreakSec;
            }
            else
            {
                _runAirStreakSec = 0f;
            }

            _flushTimer += dt;
            if (_flushTimer >= 2f)
            {
                _flushTimer = 0f;
                Evaluate(true);
            }
        }

        public void CompleteLevel(int levelIndex, int position, string heroId, bool isArenaLevel)
        {
            Data.Stats.TotalWins++;
            if (position == 1) Data.Stats.PodiumWins++;
            if (!Data.Stats.CompletedLevels.Contains(levelIndex))
                Data.Stats.CompletedLevels.Add(levelIndex);
            if (!_runDamageTaken)
            {
                Data.Stats.ZeroDamageWins++;
                if (!Data.Stats.ZeroDamageLevels.Contains(levelIndex))
                    Data.Stats.ZeroDamageLevels.Add(levelIndex);
            }
            if (!string.IsNullOrEmpty(heroId) && !Data.Stats.UsedHeroes.Contains(heroId))
                Data.Stats.UsedHeroes.Add(heroId);

            Evaluate(true);
            OnStatsUpdated?.Invoke();
        }

        public bool IsUnlocked(string trophyId) => Data.Unlocked.Any(u => u.Id == trophyId);

        public float GetProgressValue(TrophyDefinition def)
        {
            var s = Data.Stats;
            switch (def.Id)
            {
                case "first_finish": return Mathf.Min(1, s.TotalWins);
                case "zero_damage_run": return Mathf.Min(1, s.ZeroDamageWins);
                case "zero_damage_trio": return Mathf.Min(3, s.ZeroDamageLevels.Count);
                case "zero_damage_act": return MultiverseCampaignCatalog.GetMaxZeroDamageActFraction(s.ZeroDamageLevels);
                case "air_time_10": return Mathf.Min(10, s.BestAirTimeSec);
                case "air_time_30": return Mathf.Min(30, s.BestAirTimeSec);
                case "air_time_total_120": return Mathf.Min(120, s.TotalAirTimeSec);
                case "max_altitude_55": return Mathf.Min(55, s.BestAltitudeM);
                case "speed_240": return Mathf.Min(240, s.BestSpeedKmh);
                case "arena_flip_5": return Mathf.Min(5, s.TotalArenaFlips);
                case "arena_combo_8": return Mathf.Min(8, s.BestArenaCombo);
                case "arena_flawless":
                    return s.ZeroDamageLevels.Any(MultiverseCampaignCatalog.IsArenaLevel) ? 1f : 0f;
                case "sharpshooter_25": return Mathf.Min(25, s.TotalHitsScored);
                case "act_one_clear": return MultiverseCampaignCatalog.CountClearedInAct(s.CompletedLevels, 1);
                case "act_five_clear": return MultiverseCampaignCatalog.CountClearedInAct(s.CompletedLevels, 5);
                case "earth2_champion": return s.CompletedLevels.Contains(49) ? 1f : 0f;
                default: return 0f;
            }
        }

        public void ResetAllRecords()
        {
            Data = new TrophySaveData();
            Save();
            OnStatsUpdated?.Invoke();
        }

        private void Evaluate(bool forceSave)
        {
            bool changed = false;
            long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            foreach (var def in Definitions)
            {
                if (IsUnlocked(def.Id)) continue;
                if (GetProgressValue(def) >= def.Target)
                {
                    Data.Unlocked.Add(new TrophyUnlockEntry { Id = def.Id, UnlockedAtUnixMs = now });
                    changed = true;
                    OnTrophyUnlocked?.Invoke(def);
                }
            }
            if (changed || forceSave) Save();
        }

        private void Load()
        {
            try
            {
                if (!File.Exists(SavePath)) return;
                string json = File.ReadAllText(SavePath);
                var parsed = JsonUtility.FromJson<TrophySaveData>(json);
                if (parsed != null && parsed.Stats != null) Data = parsed;
            }
            catch (Exception e)
            {
                Debug.LogWarning($"[TrophyRoom] Failed to load save: {e.Message}");
            }
        }

        private void Save()
        {
            try
            {
                File.WriteAllText(SavePath, JsonUtility.ToJson(Data, true));
            }
            catch (Exception e)
            {
                Debug.LogWarning($"[TrophyRoom] Failed to save: {e.Message}");
            }
        }
    }
}
