using System.Collections;
using TMPro;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace MultiverseGP.Core
{
    /// <summary>
    /// Cinematic async scene loading screen with real progress ring, bar fill,
    /// rotating mobile gameplay tips, smooth fade-out, and optional skip button.
    /// </summary>
    public class LoadingScreenController : MonoBehaviour
    {
        [Header("Scene Target")]
        public string TargetSceneName = "MainGame";

        [Header("UI References")]
        public CanvasGroup RootGroup;
        public Image ProgressBarFill;
        public Image ProgressRingFill;
        public TextMeshProUGUI PercentText;
        public TextMeshProUGUI StageText;
        public TextMeshProUGUI TipText;
        public Button SkipButton;

        [Header("Timing")]
        public float MinDisplaySeconds = 0.65f;
        public float SkipUnlockSeconds = 6.5f;
        public float FadeDuration = 0.48f;

        private static readonly string[] Tips = new[]
        {
            "Switch between Steering Wheel, Tilt, and Arrow controls anytime.",
            "Tap FLIP or double-tap JUMP mid-air in fighting levels for a 360° flip.",
            "Boat levels ride real Gerstner waves over 1.45m-deep water.",
            "Heavy kicks and Nova blasts trigger active ragdoll knockouts.",
            "Choose Smooth, Balanced, or 4K Ultra quality in Settings.",
        };

        private bool _skipRequested;

        private void Start()
        {
            if (SkipButton != null)
            {
                SkipButton.gameObject.SetActive(false);
                SkipButton.onClick.AddListener(() => _skipRequested = true);
            }
            StartCoroutine(LoadRoutine());
            StartCoroutine(RotateTipsRoutine());
        }

        private IEnumerator RotateTipsRoutine()
        {
            int idx = 0;
            while (RootGroup == null || RootGroup.alpha > 0.01f)
            {
                if (TipText != null) TipText.text = Tips[idx % Tips.Length];
                idx++;
                yield return new WaitForSecondsRealtime(3.8f);
            }
        }

        private IEnumerator LoadRoutine()
        {
            float elapsed = 0f;
            float shownProgress = 0f;

            AsyncOperation op = SceneManager.LoadSceneAsync(TargetSceneName);
            if (op == null)
            {
                if (StageText != null) StageText.text = "Scene not in Build Settings";
                yield break;
            }
            op.allowSceneActivation = false;

            while (!op.isDone)
            {
                elapsed += Time.unscaledDeltaTime;
                float realProgress = Mathf.Clamp01(op.progress / 0.9f);
                shownProgress = Mathf.MoveTowards(shownProgress, realProgress, Time.unscaledDeltaTime * 1.4f);

                if (ProgressBarFill != null) ProgressBarFill.fillAmount = shownProgress;
                if (ProgressRingFill != null) ProgressRingFill.fillAmount = shownProgress;
                if (PercentText != null) PercentText.text = $"{Mathf.RoundToInt(shownProgress * 100f):00}%";
                if (StageText != null)
                {
                    StageText.text = realProgress < 0.35f ? "Preparing World & Shaders"
                        : realProgress < 0.7f ? "Streaming 3D Assets"
                        : realProgress < 0.98f ? "Compiling GPU Pipelines"
                        : "Ready to Race";
                }

                if (SkipButton != null && !SkipButton.gameObject.activeSelf && elapsed >= SkipUnlockSeconds)
                    SkipButton.gameObject.SetActive(true);

                if ((op.progress >= 0.9f && elapsed >= MinDisplaySeconds) || _skipRequested)
                {
                    shownProgress = 1f;
                    if (ProgressBarFill != null) ProgressBarFill.fillAmount = 1f;
                    if (ProgressRingFill != null) ProgressRingFill.fillAmount = 1f;
                    if (PercentText != null) PercentText.text = "100%";
                    yield return FadeOut();
                    op.allowSceneActivation = true;
                    yield break;
                }
                yield return null;
            }
        }

        private IEnumerator FadeOut()
        {
            if (RootGroup == null) yield break;
            float t = 0f;
            while (t < FadeDuration)
            {
                t += Time.unscaledDeltaTime;
                RootGroup.alpha = 1f - Mathf.Clamp01(t / FadeDuration);
                yield return null;
            }
            RootGroup.alpha = 0f;
        }
    }
}
