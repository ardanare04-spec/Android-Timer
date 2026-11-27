# Android Installation Guide — Billing Timer Agent

## Spesifikasi & Kompatibilitas
- **Minimum SDK**: Android 7.0 (API 24)
- **Target SDK**: Android 14 (API 34)
- **Arsitektur**: Kotlin, Jetpack Compose, MVVM + Clean Architecture, Room, Retrofit, HiveMQ MQTT, Foreground Service, WorkManager, BootReceiver.

---

## 1. Build APK (Android Studio / Gradle)

1. Buka folder `android/` di **Android Studio** (atau gunakan JDK 17 + Android SDK 34).
2. Sinkronkan Gradle (`Sync Project with Gradle Files`).
3. Jalankan unit test:
   ```bash
   ./gradlew testDebugUnitTest
   ```
4. Build APK Debug / Release:
   ```bash
   ./gradlew assembleDebug
   # atau untuk production:
   ./gradlew assembleRelease
   ```
   Output APK berada di `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 2. Instalasi di Android TV Box / TV Stick

1. Aktifkan **USB Debugging** / **Developer Options** pada TV Box atau install APK via flashdisk / `adb install`:
   ```bash
   adb install -r app-debug.apk
   ```
2. Buka aplikasi **Billing Timer Agent**.
3. Isi **Server URL** (contoh: `http://192.168.1.100:3000`) dan **MQTT Host** (`192.168.1.100`, port `1883`), lalu tekan **Register / Pair**.
4. Catat **Pairing Code** 6 karakter yang muncul di layar TV Box, lalu setujui pairing dari Web Dashboard (menu **Devices**).
5. Tekan **Grant Overlay Permission** dan aktifkan izin **Display over other apps** (`SYSTEM_ALERT_WINDOW`) untuk aplikasi **Billing Timer Agent**.

---

## 3. Catatan Keterbatasan Firmware TV Box

- **Overlay (`SYSTEM_ALERT_WINDOW`)**: Beberapa firmware Android TV Box murah membatasi atau menyembunyikan menu *Display over other apps*. Jika tidak tersedia di UI Settings, aktifkan via ADB:
  ```bash
  adb shell appops set com.billingtimer.agent SYSTEM_ALERT_WINDOW allow
  ```
- **Sleep Mode**: Mengunci/mematikan layar perangkat (`DevicePolicyManager.lockNow()`) hanya tersedia secara native jika aplikasi ditetapkan sebagai **Device Owner** (tanpa root). Jika tidak didukung, sistem otomatis menggunakan **BLACK_SCREEN** sebagai fallback dan melaporkannya ke dashboard.
- **Battery Optimization**: Pada beberapa merek (Xiaomi/Mi Box, Realme, dsb.), matikan *Battery Optimization* untuk **Billing Timer Agent** agar Foreground Service dan MQTT tidak dihentikan oleh OS.
