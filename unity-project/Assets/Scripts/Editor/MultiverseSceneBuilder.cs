#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;
using MultiverseGP.Core;

namespace MultiverseGP.Editor
{
    public static class MultiverseSceneBuilder
    {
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
    }
}
#endif
