# Marinara Engine इंस्टॉलेशन

Marinara आपके अपने डिवाइस पर चलता है। नीचे अपने डिवाइस के लिए गाइड चुनें।

## अपना प्लैटफ़ॉर्म चुनें

| आपका डिवाइस | गाइड |
| --- | --- |
| Windows, macOS या Linux | [डेस्कटॉप ऐप](installation/desktop-app.md) |
| Android फ़ोन या टैबलेट | [Android ऐप](installation/android-app.md) |
| Docker या Podman | [कंटेनर से चलाना (Docker / Podman)](installation/containers.md) |
| iPhone या iPad | [iOS / iPadOS PWA गाइड](installation/ios-pwa.md) |

## कौन सा तरीका चुनें?

- **Windows, macOS या Linux:** डेस्कटॉप ऐप इस्तेमाल करें। आप एक फ़ाइल डाउनलोड करते हैं, और Marinara अपनी विंडो में खुलता है। अगर आप इस कंप्यूटर पर पहले से Marinara इस्तेमाल करते हैं, तो ऐप आपका डेटा कॉपी करने का विकल्प देता है।
- **Android:** Android ऐप इस्तेमाल करें। यह Marinara को फ़ोन पर अपने दम पर चलाता है। यह किसी दूसरे डिवाइस पर चल रहा Marinara भी खोल सकता है।
- **होम सर्वर या बिना स्क्रीन वाला कोई और कंप्यूटर:** Docker या Podman इस्तेमाल करें। कंटेनर में Node.js की ज़रूरत नहीं पड़ती और कुछ भी बिल्ड नहीं करना पड़ता, लेकिन पहले Docker इंस्टॉल करना होता है।
- **iPhone या iPad:** इन डिवाइस पर Marinara सर्वर नहीं चला सकता। इसे किसी कंप्यूटर, होम सर्वर या Android डिवाइस पर चलाएँ, फिर Safari में खोलें। iOS गाइड में इसका तरीका बताया गया है।
- **कोड में बदलाव करना चाहते हैं:** सोर्स से चलाएँ। इसका मतलब है कि आप कोड डाउनलोड करके ऐप को अपने कंप्यूटर पर बिल्ड करते हैं। [Windows पर लॉन्चर के बिना](installation/windows.md#manual-setup-without-the-launcher) या [macOS और Linux पर लॉन्चर के बिना](installation/macos-linux.md#manual-setup-without-the-launcher) देखें।

### इंस्टॉल करने के पुराने तरीके

ये तरीके इस रिलीज़ में अब भी काम करते हैं, और आगे आने वाला कोई रिलीज़ इन्हें हटा देगा। नया इंस्टॉल करना हो, तो ऊपर बताए ऐप्स में से कोई एक इस्तेमाल करें। अपना डेटा ऐप में ले जाने के लिए [मौजूदा इंस्टॉल को ऐप में ले जाना](UPGRADING.md#move-an-existing-install-into-an-app) देखें।

| पुराना तरीका | गाइड |
| --- | --- |
| Windows इंस्टॉलर या `start.bat` | [Windows इंस्टॉलेशन](installation/windows.md) |
| macOS या Linux पर `start.sh` | [macOS / Linux इंस्टॉलेशन गाइड](installation/macos-linux.md) |
| Android पर Termux | [Android पर Termux से इंस्टॉलेशन](installation/android-termux.md) |

## आपको क्या चाहिए

- डेस्कटॉप ऐप के लिए: और कुछ नहीं।
- Android ऐप के लिए: Android 8 या उससे नया वर्ज़न। Marinara को फ़ोन पर ही चलाने के लिए काफ़ी नया **Android System WebView** भी चाहिए। [शुरू करने से पहले](installation/android-app.md#before-you-start) देखें।
- सोर्स से चलाने के लिए: **Node.js** 24, 25 या 26, और **Git**। Node.js ऐप को चलाता है। Git कोड डाउनलोड करता है और उसे अपडेट करता है। प्लैटफ़ॉर्म की गाइड में दोनों के डाउनलोड लिंक दिए गए हैं।
- Docker या Podman के लिए: Node.js की ज़रूरत नहीं। सुझाया गया Compose सेटअप प्रोजेक्ट फ़ाइलें डाउनलोड करने के लिए एक बार Git इस्तेमाल करता है।

## Marinara खोलना

डेस्कटॉप ऐप और Android ऐप Marinara को अपनी विंडो में दिखाते हैं। बाकी किसी भी इंस्टॉल में, जब Marinara चल रहा हो, तो उसी डिवाइस के ब्राउज़र में यह पता खोलें। इसे किसी दूसरे डिवाइस से इस्तेमाल न करें।

```text
http://127.0.0.1:7860
```

`127.0.0.1` का मतलब है यही डिवाइस। `7860` डिफ़ॉल्ट पोर्ट है, यानी वह नंबर जिस पर ऐप सुनता है। लॉन्चर (वे स्क्रिप्ट जो Marinara चालू करती हैं) आपके नेटवर्क के दूसरे डिवाइस को भी इस तक पहुँचने देते हैं, लेकिन जब तक आप लॉगिन सेट नहीं करते, वे डिवाइस ब्लॉक रहते हैं। डेस्कटॉप ऐप तब तक सिर्फ़ इसी कंप्यूटर पर जवाब देता है, जब तक आप [दूसरे डिवाइस को जुड़ने नहीं देते](installation/desktop-app.md#let-other-devices-connect)। Docker या Podman वाला इंस्टॉल तब तक सिर्फ़ इसी डिवाइस पर जवाब देता है, जब तक आप उसकी पोर्ट वाली लाइन नहीं बदलते। [कंटेनर](installation/containers.md#open-marinara-from-another-device) देखें।

## अपने फ़ोन पर Marinara खोलना

Android फ़ोन पर [Android ऐप](installation/android-app.md) Marinara को किसी दूसरे डिवाइस के बिना चलाता है। कहीं और चल रहा Marinara खोलने के लिए:

1. किसी कंप्यूटर या होम सर्वर पर Marinara इंस्टॉल करके चालू करें।
   डेस्कटॉप ऐप में पहले [दूसरे डिवाइस को जुड़ने देना](installation/desktop-app.md#let-other-devices-connect) के स्टेप पूरे करें। Docker या Podman में पहले [Marinara को दूसरे डिवाइस से खोलना](installation/containers.md#open-marinara-from-another-device) के स्टेप पूरे करें।
2. वहाँ लॉगिन सेट करें। [रिमोट एक्सेस](REMOTE_ACCESS.md#option-1-login-recommended) देखें।
3. वहाँ Marinara में **Settings → Advanced → Access** (सेटिंग्स → एडवांस्ड → एक्सेस) पर जाएँ। **Open on a phone or tablet** (फ़ोन या टैबलेट पर खोलें) के नीचे पता और उसका QR कोड दिखता है। अगर एक से ज़्यादा पते हों, तो उस नेटवर्क वाला पता चुनें जिस पर आपका फ़ोन है। अगर वहाँ कोई पता न दिखे, तो [फ़ोन या टैबलेट से एक्सेस](REMOTE_ACCESS.md#access-from-a-phone-or-tablet) के स्टेप पूरे करें।
4. अपने फ़ोन पर कैमरे से QR कोड स्कैन करें, या ब्राउज़र में वह पता खोलें। Android ऐप में [दूसरे डिवाइस पर चल रहे Marinara से कनेक्ट करना](installation/android-app.md#connect-to-marinara-on-another-device) के स्टेप पूरे करें।

iPhone के लिए [iOS / iPadOS PWA गाइड](installation/ios-pwa.md) देखें।

## इंस्टॉल के बाद

कनेक्शन जोड़ने, कैरेक्टर बनाने या इंपोर्ट करने और चैट शुरू करने के लिए [Marinara Engine की शुरुआत](home/welcome.md) पढ़ें। बाद में अपडेट करने के लिए [Marinara Engine को अपडेट करना](UPGRADING.md) देखें।

## मिलती-जुलती गाइड

- [डेस्कटॉप ऐप इंस्टॉलेशन गाइड](installation/desktop-app.md)
- [Android ऐप इंस्टॉलेशन गाइड](installation/android-app.md)
- [कंटेनर से चलाना (Docker / Podman)](installation/containers.md)
- [Windows इंस्टॉलेशन](installation/windows.md)
- [macOS / Linux इंस्टॉलेशन गाइड](installation/macos-linux.md)
- [Android (Termux) इंस्टॉलेशन](installation/android-termux.md)
- [iOS / iPadOS PWA गाइड](installation/ios-pwa.md)
- [Marinara Engine को अपडेट करना](UPGRADING.md)
- [Marinara Engine की शुरुआत](home/welcome.md)
