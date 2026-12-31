using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace MultiverseGP.UI
{
    public enum PedalKind { Accelerator, Brake }

    /// <summary>
    /// Native Unity uGUI animated Accelerator / Brake pedal with smooth
    /// depression tilt, finger-slide leverage modulation, travel fill bar,
    /// multi-touch pointer safety, and damped hydraulic analog output.
    /// </summary>
    public class MotorsportPedalUI : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler, IPointerExitHandler
    {
        [Header("Pedal Type")]
        public PedalKind Kind = PedalKind.Accelerator;

        [Header("Visual Refs")]
        public RectTransform PedalPlate;
        public Image TravelFillBar;
        public Image AccentRim;

        [Header("Response Tuning")]
        public float MaxTiltDegrees = 24f;
        public float MaxPressOffsetY = 8f;
        public float PressDampSpeed = 14f;
        public float ReleaseDampSpeed = 10f;

        /// <summary>Smoothed analog pedal travel from 0.0 (released) to 1.0 (floored).</summary>
        public float OutputValue { get; private set; }
        public bool IsPressed => _activePointerId.HasValue;

        private int? _activePointerId;
        private float _targetDepth;
        private float _visualDepth;
        private Vector2 _restAnchoredPos;
        private RectTransform _selfRect;

        private void Awake()
        {
            _selfRect = transform as RectTransform;
            if (PedalPlate != null)
            {
                _restAnchoredPos = PedalPlate.anchoredPosition;
                PedalPlate.pivot = Kind == PedalKind.Accelerator
                    ? new Vector2(0.5f, 0.08f)  // floor-hinged organ pedal
                    : new Vector2(0.5f, 0.90f); // top-hinged brake pedal
            }
        }

        private float ComputeLeverageDepth(PointerEventData eventData)
        {
            if (_selfRect == null) return 1f;
            if (!RectTransformUtility.ScreenPointToLocalPointInRectangle(_selfRect, eventData.position, eventData.pressEventCamera, out Vector2 localPt))
                return 1f;

            float height = Mathf.Max(1f, _selfRect.rect.height);
            float normalizedY = Mathf.Clamp01((localPt.y - _selfRect.rect.yMin) / height);
            return Kind == PedalKind.Accelerator
                ? Mathf.Clamp(0.58f + normalizedY * 0.56f, 0.55f, 1f)
                : Mathf.Clamp(0.56f + (1f - normalizedY) * 0.58f, 0.58f, 1f);
        }

        public void OnPointerDown(PointerEventData eventData)
        {
            if (_activePointerId.HasValue && _activePointerId.Value != eventData.pointerId) return;
            _activePointerId = eventData.pointerId;
            _targetDepth = ComputeLeverageDepth(eventData);
#if UNITY_ANDROID && !UNITY_EDITOR
            Handheld.Vibrate();
#endif
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (!_activePointerId.HasValue || _activePointerId.Value != eventData.pointerId) return;
            _targetDepth = ComputeLeverageDepth(eventData);
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            if (!_activePointerId.HasValue || _activePointerId.Value != eventData.pointerId) return;
            Release();
        }

        public void OnPointerExit(PointerEventData eventData)
        {
            // Keep engaged if dragging across button with active capture; release only if pointer lifted
        }

        public void Release()
        {
            _activePointerId = null;
            _targetDepth = 0f;
        }

        private void OnDisable()
        {
            _activePointerId = null;
            _targetDepth = 0f;
            _visualDepth = 0f;
            OutputValue = 0f;
        }

        private void Update()
        {
            float dt = Time.unscaledDeltaTime;
            float speed = _targetDepth > _visualDepth ? PressDampSpeed : ReleaseDampSpeed;
            float blend = 1f - Mathf.Exp(-speed * dt);
            _visualDepth = Mathf.Lerp(_visualDepth, _targetDepth, blend);
            OutputValue = _visualDepth < 0.02f ? 0f : _visualDepth;

            if (PedalPlate != null)
            {
                float tiltX = Kind == PedalKind.Accelerator
                    ? _visualDepth * MaxTiltDegrees
                    : -_visualDepth * MaxTiltDegrees;
                PedalPlate.localRotation = Quaternion.Euler(tiltX, 0f, 0f);
                PedalPlate.localScale = Vector3.one * (1f - _visualDepth * 0.05f);
                PedalPlate.anchoredPosition = _restAnchoredPos + new Vector2(0f, -_visualDepth * MaxPressOffsetY);
            }

            if (TravelFillBar != null)
            {
                TravelFillBar.fillAmount = _visualDepth;
            }

            if (AccentRim != null)
            {
                Color baseCol = Kind == PedalKind.Accelerator
                    ? new Color(0.20f, 0.83f, 0.60f, Mathf.Lerp(0.45f, 0.95f, _visualDepth))
                    : new Color(0.97f, 0.44f, 0.44f, Mathf.Lerp(0.45f, 0.95f, _visualDepth));
                AccentRim.color = baseCol;
            }
        }
    }
}
