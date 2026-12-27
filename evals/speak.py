"""Makes the four made-up test recordings with free computer voices: python3 evals/speak.py. Needs ffmpeg and the espeakng-loader package."""
import ctypes, subprocess, tempfile, wave
from pathlib import Path
import espeakng_loader

OUT = Path(__file__).parent / "recordings"
lib = ctypes.CDLL(espeakng_loader.get_library_path())
RATE = lib.espeak_Initialize(2, 0, str(espeakng_loader.get_data_path()).encode(), 0)
CALLBACK = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.c_void_p)
sound = bytearray()


@CALLBACK
def collect(samples, count, _events):
    if samples and count > 0:
        sound.extend(ctypes.string_at(samples, count * 2))
    return 0


lib.espeak_SetSynthCallback(collect)


def say(voice, text, speed=145, pitch=50):
    sound.clear()
    assert lib.espeak_SetVoiceByName(voice.encode()) == 0, voice
    lib.espeak_SetParameter(1, speed, 0)
    lib.espeak_SetParameter(3, pitch, 0)
    data = text.encode() + b"\0"
    lib.espeak_Synth(data, len(data), 0, 0, 0, 1, None, None)
    lib.espeak_Synchronize()
    return bytes(sound) + b"\0\0" * int(RATE * 0.45)


def make(name, lines, *codec):
    with tempfile.NamedTemporaryFile(suffix=".wav") as f:
        with wave.open(f.name, "wb") as w:
            w.setparams((1, 2, RATE, 0, "NONE", ""))
            for line in lines:
                w.writeframes(say(*line))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f.name, *codec, str(OUT / name)], check=True)


OUT.mkdir(exist_ok=True)
officer, person = ("en-us", 38), ("en-gb-x-rp", 78)
en = lambda who, text: (who[0], text, 145, who[1])
make("r1.m4a", [
    en(officer, "Hello, I am calling from the customs department at Mumbai airport. A parcel in your name has illegal medicines in it."),
    en(person, "What parcel? I have not sent anything."),
    en(officer, "Madam, a police case is already registered. Do not cut this call and do not tell anyone in your house."),
    en(person, "What do I have to do now?"),
    en(officer, "You must pay a security deposit of forty five thousand rupees for verification. It will be returned after two hours. If you do not pay now, officers will come to your home today."),
], "-ac", "1", "-c:a", "aac", "-b:a", "48k")
make("r2.ogg", [
    en(person, "Hi, it is Meera. I have reached the station, but the train is late by forty minutes. So please start dinner without me. I will take an auto from the station and be home by nine thirty. Bye."),
], "-ac", "1", "-c:a", "libopus", "-b:a", "16k")
make("r3.ogg", [
    ("hi", "नमस्ते, मैं बैंक से बोल रहा हूँ। आपका ए टी एम कार्ड आज बंद हो जाएगा। चालू रखने के लिए आपके फ़ोन पर अभी एक ओ टी पी आया है। वह नंबर मुझे जल्दी बता दीजिए।", 135, 45),
], "-ac", "1", "-c:a", "libopus", "-b:a", "16k")
make("r4.mp3", [
    ("mr", "नमस्कार, मी शाळेतून बोलत आहे. उद्या पालक सभा सकाळी दहा वाजता आहे. कृपया वेळेवर या. काही अडचण असेल तर शाळेच्या कार्यालयात भेटा. धन्यवाद.", 135, 60),
], "-ac", "1", "-c:a", "libmp3lame", "-b:a", "48k")
