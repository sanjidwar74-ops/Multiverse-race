using System.Collections.Generic;
using UnityEngine;

namespace MultiverseGP.Core
{
    /// <summary>
    /// Native Unity campaign index for all 8 Acts / 50 Levels matching src/game/levels.ts.
    /// </summary>
    public static class MultiverseCampaignCatalog
    {
        public struct ActRange
        {
            public int ActId;
            public string Name;
            public int StartIndex; // 0-based inclusive
            public int EndIndex;   // 0-based inclusive
            public int Count => EndIndex - StartIndex + 1;
        }

        public static readonly ActRange[] Acts = new[]
        {
            new ActRange { ActId = 1, Name = "Manhattan Flood", StartIndex = 0, EndIndex = 6 },
            new ActRange { ActId = 2, Name = "Skyscraper Flight", StartIndex = 7, EndIndex = 13 },
            new ActRange { ActId = 3, Name = "Sunridge Valley", StartIndex = 14, EndIndex = 19 },
            new ActRange { ActId = 4, Name = "Elderwood Canopy", StartIndex = 20, EndIndex = 25 },
            new ActRange { ActId = 5, Name = "Arctic Hydro-Run", StartIndex = 26, EndIndex = 32 },
            new ActRange { ActId = 6, Name = "Sahara Ambush", StartIndex = 33, EndIndex = 39 },
            new ActRange { ActId = 7, Name = "Helios Ruins & Peaks", StartIndex = 40, EndIndex = 45 },
            new ActRange { ActId = 8, Name = "Voidway to Earth-2", StartIndex = 46, EndIndex = 49 },
        };

        // Zero-based indices of face-to-face arena combat chapters (Lv 43 & Lv 45)
        private static readonly HashSet<int> ArenaIndices = new HashSet<int> { 42, 44 };

        public static bool IsArenaLevel(int levelIndex) => ArenaIndices.Contains(levelIndex);

        public static int CountClearedInAct(List<int> completedLevels, int actId)
        {
            foreach (var act in Acts)
            {
                if (act.ActId != actId) continue;
                int count = 0;
                foreach (int idx in completedLevels)
                {
                    if (idx >= act.StartIndex && idx <= act.EndIndex) count++;
                }
                return count;
            }
            return 0;
        }

        public static float GetMaxZeroDamageActFraction(List<int> zeroDamageLevels)
        {
            float best = 0f;
            foreach (var act in Acts)
            {
                int done = 0;
                foreach (int idx in zeroDamageLevels)
                {
                    if (idx >= act.StartIndex && idx <= act.EndIndex) done++;
                }
                float frac = (float)done / Mathf.Max(1, act.Count);
                if (frac >= 1f) return 1f;
                if (frac > best) best = frac;
            }
            return best;
        }
    }
}
