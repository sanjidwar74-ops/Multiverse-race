#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;
using MultiverseGP.Core;
using MultiverseGP.Vehicle;
using MultiverseGP.Water;
using UnityEditor.SceneManagement;
using UnityEngine.SceneManagement;
using UnityEngine.UI;
using System.IO;

namespace MultiverseGP.Editor
{
    public static class MultiverseSceneBuilder
    {
        private const string BootScenePath = "Assets/Scenes/BootLoading.unity";
        private const string MainScenePath = "Assets/Scenes/MainGame.unity";

        [InitializeOnLoadMethod]
        private static void EnsureBuildScenes()
        {
            ConfigureAndroidBuild();
            EnsureScenes();
        }

        [MenuItem("Tools/Multiverse GP/Configure Android URP Build")]
        public static void ConfigureAndroidBuild()
        {
            PlayerSettings.productName = "Multiverse GP";
            PlayerSettings.companyName = "MultiverseGP";
            PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, MultiverseConstants.AndroidPackageId);
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.allowedAutorotateToPortrait = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;

            PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel26;

            EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
            Debug.Log("[Multiverse GP] Configured Android URP (IL2CPP + ARM64, Linear, Landscape, com.multiversegp.earth2).");
        }

        private static void EnsureScenes()
        {
            if (!Directory.Exists("Assets/Scenes"))
                AssetDatabase.CreateFolder("Assets", "Scenes");

            if (!File.Exists(BootScenePath))
            {
                Scene bootScene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                GameObject bootRoot = new GameObject("BootLoading");
                Canvas canvas = bootRoot.AddComponent<Canvas>();
                canvas.renderMode = RenderMode.ScreenSpaceOverlay;
                bootRoot.AddComponent<CanvasScaler>();
                bootRoot.AddComponent<GraphicRaycaster>();
                bootRoot.AddComponent<LoadingScreenController>();
                EditorSceneManager.SaveScene(bootScene, BootScenePath);
            }

            if (!File.Exists(MainScenePath))
            {
                Scene mainScene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                new GameObject("MultiverseGame").AddComponent<MultiverseVehicleController>();
                new GameObject("GerstnerWater").AddComponent<GerstnerWaterController>();
                EditorSceneManager.SaveScene(mainScene, MainScenePath);
            }

            EditorBuildSettings.scenes = new[]
            {
                new EditorBuildSettingsScene(BootScenePath, true),
                new EditorBuildSettingsScene(MainScenePath, true)
            };

            Scene activeBootScene = EditorSceneManager.OpenScene(BootScenePath, OpenSceneMode.Single);
            EditorSceneManager.MarkSceneDirty(activeBootScene);
            AssetDatabase.SaveAssets();

            Debug.Log("[Multiverse GP] Ensured BootLoading and MainGame scenes in Build Settings.");
        }
    }
}
#endif
