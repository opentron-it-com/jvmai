# JVMAI Hands-Free JARVIS Voice Demo (Java 21 + sherpa-onnx)

Offline, zero-Python-runtime Speech-to-Text (Whisper), Voice Activity Detection (Silero VAD), and JARVIS Text-to-Speech (Piper ONNX) running natively in Java 21.

## Quick Start

### 1. Download & Prepare Models (One-Time Setup)
Run the setup script for your OS to download `silero_vad.onnx`, `whisper-tiny.en`, `espeak-ng-data`, and convert `jarvis-medium.onnx`:

* **Windows (PowerShell):**
  ```powershell
  .\setup_models.ps1
  ```
* **Linux / macOS:**
  ```bash
  chmod +x setup_models.sh && ./setup_models.sh
  ```

### 2. Build & Run
Make sure **Java 21+** and **Maven** are installed:
```bash
mvn compile exec:java
```
*(Note: If you are on Linux or macOS instead of Windows, update `sherpa-onnx-native-lib-win-x64` in `pom.xml` to `-linux-x64` or `-osx-universal2`.)*
