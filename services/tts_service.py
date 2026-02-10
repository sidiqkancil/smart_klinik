import azure.cognitiveservices.speech as speechsdk
import os

# 🔧 ISI DENGAN KEY & REGION AZURE MU
SPEECH_KEY = "ISI_KEY_AZURE_KAMU_DI_SINI"
SPEECH_REGION = "southeastasia"  # Lokasi yang paling dekat dengan Indonesia

def generate_neural_tts(text: str, filepath: str) -> bool:
    try:
        speech_config = speechsdk.SpeechConfig(
            subscription=SPEECH_KEY, 
            region=SPEECH_REGION
        )

        # 🎙️ Suara perempuan bahasa Indonesia
        speech_config.speech_synthesis_voice_name = "id-ID-GitarNeural"

        audio_config = speechsdk.audio.AudioOutputConfig(filename=filepath)

        synthesizer = speechsdk.SpeechSynthesizer(
            speech_config=speech_config,
            audio_config=audio_config
        )

        result = synthesizer.speak_text_async(text).get()

        return result.reason == speechsdk.ResultReason.SynthesizingAudioCompleted

    except Exception as e:
        print("❌ Error Azure TTS:", e)
        return False
