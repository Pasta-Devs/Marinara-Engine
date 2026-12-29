# रिलीज़ चैनल

रिलीज़ चैनल Marinara का वह वर्शन है जो आप चलाते हैं। ज़्यादातर लोग **Latest stable** पर रहते हैं। नई सुविधाएँ रिलीज़ से पहले आज़माने के लिए किसी दूसरे चैनल पर स्विच करें, और जब चाहें वापस आ जाएँ।

| चैनल | ब्रांच | यह क्या है |
| --- | --- | --- |
| **Latest stable** | `main` | सबसे नई रिलीज़। यही सामान्य चुनाव है। |
| **Staging/UAT** | `staging` | अगली रिलीज़, जब उसकी जाँच चल रही हो। इसमें नई सुविधाएँ सबसे पहले आती हैं, और इसमें बग हो सकते हैं। |
| **ui/kolacheee** | `ui/kolacheee` | kolacheee का वर्शन, जिसका लेआउट और डिज़ाइन अलग है। इसे हर दिन **Staging/UAT** के बदलाव मिलते हैं, और इसके अपने बदलाव भी। |

ब्रांच GitHub पर Marinara के कोड में काम की एक लाइन है। चैनलों की सूची ऐप अपडेट किए बिना बदल सकती है।

> **चेतावनी:** प्री-रिलीज़ चैनल आपका डेटा नए स्टोरेज फ़ॉर्मैट में सेव कर सकता है, जिसे **Latest stable** नहीं खोल सकता। स्विच करने से पहले **Download backup** (बैकअप डाउनलोड करें) से बैकअप बना लें। देखें [पुराने वर्शन पर वापस जाना](../UPGRADING.md#downgrading-to-an-older-version)।

<a id="which-way-works-on-your-device"></a>

## आपके डिवाइस पर कौन-सा तरीका काम करता है

| आपका इंस्टॉल | स्विच कैसे करें |
| --- | --- |
| Windows, macOS या Linux पर डेस्कटॉप ऐप | ऐप की **Settings** (सेटिंग्स) में। देखें [डेस्कटॉप ऐप](#desktop-app)। |
| GitHub से Android ऐप | ऐप की **Settings** (सेटिंग्स) में। देखें [Android ऐप](#android-app)। |
| Google Play से Android ऐप | संभव नहीं। Google Play से इंस्टॉल किए गए ऐप में **Release channel** (रिलीज़ चैनल) नहीं होता। चैनल आज़माने के लिए GitHub वाला ऐप इस्तेमाल करें। |
| iPhone या iPad ऐप | हर चैनल के TestFlight लिंक से। देखें [iPhone और iPad ऐप](#iphone-and-ipad-app)। |
| `start.bat`, `start.sh` या Termux | **Settings** (सेटिंग्स) में या दो कमांड से। देखें [लॉन्चर और सोर्स वाले इंस्टॉल](#launcher-and-source-installs)। |
| Docker या Podman | सिर्फ़ **Latest stable** और **Staging/UAT**। देखें [Docker या Podman](#docker-or-podman)। |

<a id="desktop-app"></a>

## डेस्कटॉप ऐप

डेस्कटॉप ऐप **Latest stable** के साथ आता है। चैनल आप ऐप में ही बदलते हैं। नए इंस्टॉल के लिए पहले ऐप इंस्टॉल करें, देखें [डेस्कटॉप ऐप](desktop-app.md), फिर स्विच करें।

### ui/kolacheee या Staging/UAT पर स्विच करें

1. **Settings → Advanced → Server & updates** (सेटिंग्स → एडवांस्ड → सर्वर और अपडेट) खोलें और **Release channel** (रिलीज़ चैनल) ढूँढें।
2. **ui/kolacheee** या **Staging/UAT** चुनें। उसके नीचे की लाइन बताती है कि वह चैनल क्या है।
3. **Switch channel** (चैनल बदलें) पर क्लिक करें, फिर ऐप के सवाल में **Accept** (स्वीकार करें) पर क्लिक करें।
4. **Restart now** (अभी रीस्टार्ट करें) पर क्लिक करें, या अगली बार ऐप शुरू करने पर स्विच करने के लिए **Later** (बाद में) पर क्लिक करें।

किसी चैनल पर पहली बार शुरू होने में दस मिनट या उससे ज़्यादा लगते हैं, क्योंकि ऐप GitHub से ब्रांच डाउनलोड करके उसे बिल्ड करता है। उसके बाद ट्रे आइकन के मेनू में **Channel:** (चैनल) के बाद चैनल का नाम दिखता है।

### Latest stable पर वापस जाएँ

**Release channel** (रिलीज़ चैनल) में **Latest stable** चुनें, **Switch channel** (चैनल बदलें) पर क्लिक करें, फिर ऐप रीस्टार्ट करें। **ui/kolacheee** और **Staging/UAT** के बीच जाने के लिए दूसरा चैनल इसी तरह चुनें।

अपडेट, बैकअप और बिल्ड फ़ेल होने पर क्या होता है, यह जानने के लिए देखें [प्री-रिलीज़ चैनल पर स्विच करें](desktop-app.md#switch-to-a-pre-release-channel)।

<a id="android-app"></a>

## Android ऐप

रिलीज़ चैनल सिर्फ़ GitHub वाले Android ऐप में हैं। Google Play वाली कॉपी को उसके वर्शन Google Play से मिलते हैं। GitHub से ऐप इंस्टॉल करने के लिए देखें [Android ऐप](android-app.md)।

### ui/kolacheee या Staging/UAT पर स्विच करें

1. **Settings → Advanced → App version** (सेटिंग्स → एडवांस्ड → ऐप वर्शन) खोलें और **Release channel** (रिलीज़ चैनल) ढूँढें।
2. **ui/kolacheee** या **Staging/UAT** चुनें।
3. **Switch channel** (चैनल बदलें) पर टैप करें। ऐप चैनल डाउनलोड करता है और दिखाता है कि कितना हो गया।
4. **Restart now** (अभी रीस्टार्ट करें) पर टैप करें। Marinara नए चैनल पर फिर से शुरू होता है।

डाउनलोड के लिए इंटरनेट कनेक्शन और थोड़ी खाली स्टोरेज चाहिए।

### Latest stable पर वापस जाएँ

**Release channel** (रिलीज़ चैनल) में **Latest stable** चुनें, **Switch channel** (चैनल बदलें) पर टैप करें, फिर **Restart now** (अभी रीस्टार्ट करें) पर टैप करें।

अपडेट और चैनल शुरू न होने पर क्या होता है, यह जानने के लिए देखें [प्री-रिलीज़ चैनल पर स्विच करें](android-app.md#switch-to-a-pre-release-channel)।

<a id="iphone-and-ipad-app"></a>

## iPhone और iPad ऐप

iPhone ऐप अपना नया वर्शन खुद डाउनलोड नहीं कर सकता। इसलिए हर प्री-रिलीज़ चैनल अपने अलग TestFlight बिल्ड के रूप में आता है। TestFlight Apple का ऐप है, जिससे App Store में आने से पहले ऐप टेस्ट किए जाते हैं।

### ui/kolacheee या Staging/UAT पर स्विच करें

1. App Store से **TestFlight** इंस्टॉल करें।
2. अपने iPhone या iPad पर अपने चुने हुए चैनल का लिंक खोलें: [TestFlight पर ui/kolacheee](https://testflight.apple.com/join/dQFpkG5g) या [TestFlight पर Staging/UAT](https://testflight.apple.com/join/j5NWcw7e)।
3. **Accept** (स्वीकार करें) पर टैप करें, फिर TestFlight में **Install** (इंस्टॉल करें) पर टैप करें। TestFlight बिल्ड आपके मौजूदा ऐप की जगह ले लेता है, और आपका डेटा बना रहता है।

सिर्फ़ एक चैनल से जुड़ें। दो चैनल होने पर TestFlight वही बिल्ड इंस्टॉल करता है जो ज़्यादा नया हो। एक चैनल से दूसरे पर जाने के लिए TestFlight में वह चैनल खोलें जिसे आप छोड़ रहे हैं, **Stop Testing** (टेस्टिंग बंद करें) पर टैप करें, फिर दूसरे चैनल का लिंक खोलें।

आप कौन-सा चैनल चला रहे हैं, यह देखने के लिए **Settings → Advanced → App version** (सेटिंग्स → एडवांस्ड → ऐप वर्शन) खोलें और **Release channel** (रिलीज़ चैनल) ढूँढें।

### Latest stable पर वापस जाएँ

Apple की मंज़ूरी मिलने के बाद App Store से Marinara Engine इंस्टॉल करें। तब तक TestFlight चैनल ही ऐप चलाने का अकेला तरीका हैं। देखें [प्री-रिलीज़ वर्शन आज़माएँ](iphone-app.md#try-a-pre-release-version)।

<a id="launcher-and-source-installs"></a>

## लॉन्चर और सोर्स वाले इंस्टॉल

यह हिस्सा उस Marinara के लिए है जो `start.bat`, `start.sh` या Termux से इंस्टॉल हुआ हो, या कोड से हाथ से सेट किया गया हो। ऐसे इंस्टॉल किसी एक ब्रांच की Git कॉपी होते हैं। लॉन्चर हर बार शुरू होने पर उसी ब्रांच से अपडेट करता है जिस पर आप हैं, बशर्ते वह ब्रांच सूची में दिया गया चैनल हो।

### सेटिंग्स में स्विच करें

1. जिस कंप्यूटर पर Marinara चलता है, उस पर `http://127.0.0.1:7860` खोलें।
2. **Settings → Advanced → Server & updates** (सेटिंग्स → एडवांस्ड → सर्वर और अपडेट) खोलें और **Release channel** (रिलीज़ चैनल) ढूँढें।
3. **ui/kolacheee**, **Staging/UAT** या **Latest stable** चुनें।
4. **Switch to** (इस पर स्विच करें) और उसके बाद चैनल के नाम वाले बटन पर क्लिक करें। काम चलते समय बटन पर **Switching…** (स्विच हो रहा है…) दिखता है।
5. "Update applied successfully. Please relaunch the app to use the new version." (अपडेट लागू हो गया, नया वर्शन इस्तेमाल करने के लिए ऐप फिर से शुरू करें) संदेश का इंतज़ार करें। इसके बाद Marinara बंद हो जाता है। उसे अपने लॉन्चर से फिर से शुरू करें।

वर्शन 2.5.4 और उससे पुराने वर्शन में सिर्फ़ **Latest stable** और **Staging/UAT** दिखते हैं। उन पर पहले **Staging/UAT** पर स्विच करें। उसके बाद सूची में **ui/kolacheee** दिखेगा, और आप फिर से स्विच कर सकते हैं।

यह बटन उसी कंप्यूटर से काम करता है जिस पर Marinara चलता है। किसी दूसरे डिवाइस के लिए [Apply update](../UPGRADING.md#apply-update) वाली सेटिंग्स चाहिए।

### कमांड से स्विच करें

Marinara बंद करें, फिर Marinara फ़ोल्डर में टर्मिनल खोलें: Windows पर Command Prompt, Android पर Termux। कमांड हर सिस्टम पर एक जैसी हैं।

**ui/kolacheee** के लिए:

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

**Staging/UAT** के लिए:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

**Latest stable** पर वापस जाने के लिए:

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

फिर हमेशा की तरह अपने लॉन्चर से Marinara शुरू करें (`start.bat`, `./start.sh` या `./start-termux.sh`)। वह नई ब्रांच इंस्टॉल और बिल्ड करता है, फिर हर बार शुरू होने पर उसी को फ़ॉलो करता है।

अगर `git checkout` कहे कि आपके लोकल बदलाव ओवरराइट हो जाएँगे, तो Marinara फ़ोल्डर की फ़ाइलें बदली गई हैं। उनकी एक कॉपी सेव करें, `git stash` चलाएँ, फिर कमांड दोबारा चलाएँ।

### शुरुआत से ui/kolacheee इंस्टॉल करें

**ui/kolacheee** पर नई कॉपी सेट करने के लिए, कोड डाउनलोड करते समय ब्रांच का नाम जोड़ें:

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

फिर [Windows इंस्टॉलेशन](windows.md#install-from-source) या [macOS और Linux इंस्टॉलेशन](macos-linux.md) के बाकी कदम पूरे करें।

<a id="docker-or-podman"></a>

## Docker या Podman

कंटेनर इमेज सिर्फ़ **Latest stable** और **Staging/UAT** के लिए हैं, इसलिए कंटेनर **ui/kolacheee** नहीं चला सकते। इन दोनों के बीच जाने के लिए इमेज टैग बदलें, देखें [कंटेनर इंस्टॉलेशन](containers.md)। **Staging/UAT** को उसका अपना वॉल्यूम दें, ताकि वह आपका स्टेबल डेटा न बदल सके।

किसी सर्वर पर **ui/kolacheee** आज़माने के लिए उसकी जगह [लॉन्चर या सोर्स वाला इंस्टॉल](#launcher-and-source-installs) इस्तेमाल करें।
