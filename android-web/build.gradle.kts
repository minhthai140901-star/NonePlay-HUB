// The web app in src/ packaged for Android. Run `node android-web/build-web.mjs` first.
plugins { alias(libs.plugins.android.application) }

android {
  namespace = "com.aistudio.pureplay.vqnxrt"
  compileSdk = 36

  defaultConfig {
    applicationId = "com.aistudio.pureplay.vqnxrt"
    minSdk = 24
    targetSdk = 35
    versionCode = 5
    versionName = "2.3"
  }
  sourceSets["main"].apply {
    manifest.srcFile("AndroidManifest.xml")
    java.setSrcDirs(listOf("java"))
    res.setSrcDirs(listOf("res", "web-dist/res"))
    assets.setSrcDirs(listOf("web-dist/assets"))
  }
  buildTypes {
    release {
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
      // Left unsigned on purpose: the real key never leaves the owner's computer.
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
  }
}

dependencies { implementation("com.google.android.gms:play-services-auth:22.0.0") }
