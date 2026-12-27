import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The website's own files are copied into the app, so it opens instantly and works offline.
val webAssets = layout.buildDirectory.dir("webAssets")
val copyWeb = tasks.register<Sync>("copyWeb") {
    from(rootProject.file("..")) {
        include("index.html", "sw.js", "manifest.webmanifest", "css/**", "js/**", "icons/**")
    }
    into(webAssets.map { it.dir("web") })
}

// The signing key is NOT in the repo. key.properties (ignored by git) says where it is:
//   file=/path/taskstack.jks
//   pass=...
val keyFile = rootProject.file("key.properties")
val key = Properties().apply { if (keyFile.exists()) keyFile.inputStream().use { load(it) } }

android {
    namespace = "io.github.utkarshup49.taskstack"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.utkarshup49.taskstack"
        minSdk = 29          // Android 10
        targetSdk = 35
        versionCode = 2      // +1 for every APK you give out, or phones refuse to update
        versionName = "1.0.1"
    }
    buildFeatures { buildConfig = true }

    signingConfigs {
        if (keyFile.exists()) create("release") {
            storeFile = file(key.getProperty("file"))
            storePassword = key.getProperty("pass")
            keyAlias = "taskstack"
            keyPassword = key.getProperty("pass")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keyFile.exists()) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    sourceSets["main"].assets.srcDir(webAssets)
}
tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.browser:browser:1.9.0")                      // Google sign-in through the phone's browser
    implementation("com.google.android.gms:play-services-auth:21.4.0")    // silent Google sign-in (after the one-time setup)
    implementation("androidx.health.connect:connect-client:1.1.0")         // sleep and workouts from a watch
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    testImplementation("junit:junit:4.13.2")
}
