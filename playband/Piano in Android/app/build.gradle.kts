plugins {
    id("com.android.application")
}

android {
    namespace = "com.example.grandpiano"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.example.grandpiano"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.1"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// The web version (piano/index.html) is the source of truth: copy it into the APK assets on every build.
// When this project is used on its own, the copy already in src/main/assets is used as-is.
val webIndex = rootProject.file("../piano/index.html")
val syncWebIndex by tasks.registering(Copy::class) {
    onlyIf { webIndex.exists() }
    from(webIndex)
    into("src/main/assets")
}
tasks.named("preBuild") { dependsOn(syncWebIndex) }
