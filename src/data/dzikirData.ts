export interface QuranRef {
  surah: number;
  ayahFrom: number;
  ayahTo: number;
}

export interface DzikirItem {
  id: string;
  title: string;
  arabic: string;
  latin: string;
  translation: string;
  repeat: number;
  quranRef?: QuranRef;
}

export interface KeutamaanInfo {
  text: string;
  source: string;
}

export const DZIKIR_PAGI: DzikirItem[] = [
  {
    "id": "pagi-1",
    "title": "Ta'awudz",
    "arabic": "أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ",
    "latin": "A'uudzu billahi minasy-syaithaanir rajiim",
    "translation": "Aku berlindung kepada Allah dari godaan syaitan yang terkutuk.",
    "repeat": 1
  },
  {
    "id": "pagi-2",
    "title": "Ayat Kursi",
    "quranRef": {
      "surah": 2,
      "ayahFrom": 255,
      "ayahTo": 255
    },
    "arabic": "اللَّهُ لاَ إِلَهَ إِلاَّ هُوَ الْحَيُّ الْقَيُّومُ، لاَ تَأْخُذُهُ سِنَةٌ وَلاَ نَوْمٌ، لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ، مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلاَّ بِإِذْنِهِ، يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ، وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلاَّ بِمَا شَاءَ، وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضِ، وَلَا يَئُودُهُ حِفْظُهُمَا، وَهُوَ الْعَلِيُّ الْعَظِيمُ",
    "latin": "Allahu laa ilaaha illa huwal hayyul qayyuum. Laa ta'khudzuhuu sinatuw wa laa nauum. Lahuu maa fis samaawaati wa maa fil ardh. Man dzal ladzii yasyfa'u 'indahuu illaa bi idznih. Ya'lamu maa baina aidiihim wa maa khalfahum. Wa laa yuhiithuuna bi syai'im min 'ilmihii illaa bi maa syaa'. Wasi'a kursiyyuhus samaawaati wal ardh. Wa laa ya'uuduhuu hifzhuhumaa wa huwal 'aliyyul 'azhiim.",
    "translation": "Allah, tidak ada ilah (yang berhak disembah) melainkan Dia, yang hidup kekal lagi terus menerus mengurus (makhluk-Nya). Dia tidak mengantuk dan tidak tidur. Kepunyaan-Nya apa yang di langit dan di bumi. Tiada yang dapat memberi syafa'at di sisi-Nya tanpa seizin-Nya. Dia mengetahui apa-apa yang di hadapan mereka dan di belakang mereka. Mereka tidak mengetahui apa-apa dari ilmu Allah melainkan apa yang dikehendaki-Nya. Kursi Allah meliputi langit dan bumi. Dia tidak merasa berat memelihara keduanya. Dan Dia Maha Tinggi lagi Maha besar. (QS. Al-Baqarah:255)",
    "repeat": 1
  },
  {
    "id": "pagi-3",
    "title": "Al-Ikhlas",
    "quranRef": {
      "surah": 112,
      "ayahFrom": 1,
      "ayahTo": 4
    },
    "arabic": "بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ\nقُلْ هُوَ اللَّهُ أَحَدٌ ۝١ اللَّهُ الصَّمَدُ ۝٢ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝٣ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ ۝٤",
    "latin": "Qul huwallaahu ahad. Allaahush-shamad. Lam yalid wa lam yuulad. Wa lam yakun lahuu kufuwan ahad.",
    "translation": "Dengan menyebut nama Allah Yang Maha Pengasih lagi Maha Penyayang. Katakanlah: Dialah Allah, Yang Maha Esa. Allah adalah ilah yang bergantung kepada-Nya segala urusan. Dia tidak beranak dan tiada pula diperanakkan, dan tidak ada seorang pun yang setara dengan Dia. (QS. Al Ikhlas: 1-4)",
    "repeat": 3
  },
  {
    "id": "pagi-4",
    "title": "Al-Falaq",
    "quranRef": {
      "surah": 113,
      "ayahFrom": 1,
      "ayahTo": 5
    },
    "arabic": "بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ\nقُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝١ مِن شَرِّ مَا خَلَقَ ۝٢ وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝٣ وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝٤ وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ ۝٥",
    "latin": "Qul a'uudzu birabbil falaq. Min syarri maa khalaq. Wa min syarri ghaasiqin idzaa waqab. Wa min syarrin naffaatsaati fil 'uqad. Wa min syarri haasidin idzaa hasad.",
    "translation": "Dengan menyebut nama Allah Yang Maha Pengasih lagi Maha Penyayang. Katakanlah: Aku berlindung kepada Rabb yang menguasai shubuh, dari kejahatan makhluk-Nya, dan dari kejahatan malam apabila telah gelap gulita, dan dari kejahatan-kejahatan wanita tukang sihir yang menghembus pada buhul-buhul, dan dari kejahatan orang yang dengki apabila ia dengki. (QS. Al Falaq: 1-5)",
    "repeat": 3
  },
  {
    "id": "pagi-5",
    "title": "An-Naas",
    "quranRef": {
      "surah": 114,
      "ayahFrom": 1,
      "ayahTo": 6
    },
    "arabic": "بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ\nقُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝١ مَلِكِ النَّاسِ ۝٢ إِلَهِ النَّاسِ ۝٣ مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝٤ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝٥ مِنَ الْجِنَّةِ وَالنَّاسِ ۝٦",
    "latin": "Qul a'uudzu birabbin naas. Malikin naas. Ilaahin naas. Min syarril waswaasil khannaas. Alladzii yuwaswisu fii shuduurin naas. Minal jinnati wan naas.",
    "translation": "Dengan menyebut nama Allah Yang Maha Pengasih lagi Maha Penyayang. Katakanlah: Aku berlindung kepada Rabb manusia. Raja manusia. Sembahan manusia, dari kejahatan (bisikan) syaitan yang biasa bersembunyi, yang membisikkan (kejahatan) ke dalam dada manusia, dari jin dan manusia. (QS. An Naas: 1-6)",
    "repeat": 3
  },
  {
    "id": "pagi-6",
    "title": "Doa Pagi 1",
    "arabic": "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لاَ إِلَـهَ إِلاَّ اللهُ وَحْدَهُ لاَ شَرِيْكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيْرُ. رَبِّ أَسْأَلُكَ خَيْرَ مَا فِيْ هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوْذُ بِكَ مِنْ شَرِّ مَا فِيْ هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوْذُ بِكَ مِنَ الْكَسَلِ وَسُوْءِ الْكِبَرِ، رَبِّ أَعُوْذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ",
    "latin": "Ashbahnaa wa ashbahal mulku lillah. Walhamdulillah. Laa ilaaha illallaahu wahdahuu laa syariika lah. Lahul mulku wa lahul hamdu wa huwa 'alaa kulli syai'in qadiir. Rabbi as'aluka khaira maa fii haadzal yaumi wa khaira maa ba'dahu. Wa a'uudzu bika min syarri maa fii haadzal yaumi wa syarri maa ba'dahu. Rabbi a'uudzu bika minal kasali wa suu'il kibar. Rabbi a'uudzu bika min 'adzaabin fin naari wa 'adzaabin fil qabr.",
    "translation": "Kami telah memasuki waktu pagi dan kerajaan hanya milik Allah, segala puji bagi Allah. Tidak ada ilah (yang berhak disembah) kecuali Allah semata, tiada sekutu bagi-Nya. Milik Allah kerajaan dan bagi-Nya pujian. Dia-lah Yang Mahakuasa atas segala sesuatu. Wahai Rabbku, aku mohon kepada-Mu kebaikan di hari ini dan kebaikan sesudahnya. Aku berlindung kepada-Mu dari kejahatan hari ini dan kejahatan sesudahnya. Wahai Rabbku, aku berlindung kepada-Mu dari kemalasan dan kejelekan di hari tua. Wahai Rabbku, aku berlindung kepada-Mu dari siksaan di neraka dan siksaan di alam kubur.",
    "repeat": 1
  },
  {
    "id": "pagi-7",
    "title": "Doa Pagi 2",
    "arabic": "اَللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوْتُ وَإِلَيْكَ النُّشُوْرُ",
    "latin": "Allahumma bika ashbahnaa, wa bika amsainaa, wa bika nahyaa, wa bika namuutu wa ilaikan nusyuur.",
    "translation": "Ya Allah, dengan rahmat dan pertolongan-Mu kami memasuki waktu pagi, dan dengan rahmat dan pertolongan-Mu kami memasuki waktu petang. Dengan rahmat dan pertolongan-Mu kami hidup dan dengan kehendak-Mu kami mati. Dan kepada-Mu kebangkitan (bagi semua makhluk).",
    "repeat": 1
  },
  {
    "id": "pagi-8",
    "title": "Sayyidul Istighfar",
    "arabic": "اَللَّهُمَّ أَنْتَ رَبِّيْ لاَ إِلَـهَ إِلاَّ أَنْتَ، خَلَقْتَنِيْ وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوْذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوْءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوْءُ بِذَنْبِيْ فَاغْفِرْ لِيْ فَإِنَّهُ لاَ يَغْفِرُ الذُّنُوْبَ إِلاَّ أَنْتَ",
    "latin": "Allahumma anta rabbii laa ilaaha illaa anta, khalaqtanii wa ana 'abduka, wa ana 'alaa 'ahdika wa wa'dika mas tatha'tu. A'uudzu bika min syarri maa shana'tu. Abuu'u laka bi ni'matika 'alayya, wa abuu'u bi dzanbii faghfirlii fa innahuu laa yaghfirudz dzunuuba illaa anta.",
    "translation": "Ya Allah, Engkau adalah Rabbku, tidak ada ilah yang berhak disembah kecuali Engkau, Engkaulah yang menciptakanku. Aku adalah hamba-Mu. Aku akan setia pada perjanjianku pada-Mu (yaitu aku akan mentauhidkan-Mu) semampuku dan aku yakin akan janji-Mu (berupa surga untukku). Aku berlindung kepada-Mu dari kejelekan yang kuperbuat. Aku mengakui nikmat-Mu kepadaku dan aku mengakui dosaku. Oleh karena itu, ampunilah aku. Sesungguhnya tiada yang mengampuni dosa kecuali Engkau.",
    "repeat": 1
  },
  {
    "id": "pagi-9",
    "title": "Syahadat & Persaksian",
    "arabic": "اَللَّهُمَّ إِنِّيْ أَصْبَحْتُ أُشْهِدُكَ وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلاَئِكَتَكَ وَجَمِيْعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللهُ لاَ إِلَـهَ إِلاَّ أَنْتَ وَحْدَكَ لاَ شَرِيْكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُوْلُكَ",
    "latin": "Allahumma innii ashbahtu usyhiduka wa usyhidu hamalata 'arsyika, wa malaa'ikataka wa jamii'a khalqika, annaka antallahu laa ilaaha illaa anta wahdaka laa syariika laka, wa anna muhammadan 'abduka wa rasuuluka.",
    "translation": "Ya Allah, sesungguhnya aku di waktu pagi ini mempersaksikan Engkau, malaikat yang memikul 'Arys-Mu, malaikat-malaikat dan seluruh makhluk-Mu, bahwa sesungguhnya Engkau adalah Allah, tiada ilah yang berhak disembah kecuali Engkau semata, tiada sekutu bagi-Mu dan sesungguhnya Muhammad adalah hamba dan utusan-Mu.",
    "repeat": 4
  },
  {
    "id": "pagi-23",
    "title": "Syukur Nikmat",
    "arabic": "اَللَّهُمَّ مَا أَصْبَحَ بِيْ مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لاَ شَرِيْكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ",
    "latin": "Allahumma maa ashbaha bii min ni'matin au bi ahadin min khalqika faminka wahdaka laa syariika lak, falakal hamdu wa lakasy syukru.",
    "translation": "Ya Allah, nikmat apa pun yang ada padaku atau pada salah seorang makhluk-Mu di pagi ini, semuanya berasal dari-Mu semata, tiada sekutu bagi-Mu. Maka bagi-Mu segala puji dan bagi-Mu rasa syukur. (HR. Abu Dawud) Barangsiapa membacanya di pagi hari, sungguh ia telah menunaikan syukur hari itu.",
    "repeat": 1
  },
  {
    "id": "pagi-21",
    "title": "Keselamatan Badan & Indera",
    "arabic": "اَللَّهُمَّ عَافِنِيْ فِيْ بَدَنِيْ، اَللَّهُمَّ عَافِنِيْ فِيْ سَمْعِيْ، اَللَّهُمَّ عَافِنِيْ فِيْ بَصَرِيْ، لاَ إِلَـهَ إِلاَّ أَنْتَ. اَللَّهُمَّ إِنِّيْ أَعُوْذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوْذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لاَ إِلَـهَ إِلاَّ أَنْتَ",
    "latin": "Allahumma 'aafinii fii badanii, allahumma 'aafinii fii sam'ii, allahumma 'aafinii fii basharii, laa ilaaha illaa anta. Allahumma innii a'uudzu bika minal kufri wal faqri, wa a'uudzu bika min 'adzaabil qabri, laa ilaaha illaa anta.",
    "translation": "Ya Allah, selamatkanlah tubuhku. Ya Allah, selamatkanlah pendengaranku. Ya Allah, selamatkanlah penglihatanku. Tidak ada ilah yang berhak disembah kecuali Engkau. Ya Allah, sesungguhnya aku berlindung kepada-Mu dari kekufuran dan kefakiran. Aku berlindung kepada-Mu dari siksa kubur. Tidak ada ilah yang berhak disembah kecuali Engkau. (HR. Abu Dawud)",
    "repeat": 3
  },
  {
    "id": "pagi-20",
    "title": "Hasbiyallah",
    "arabic": "حَسْبِيَ اللهُ لاَ إِلَـهَ إِلاَّ هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيْمِ",
    "latin": "Hasbiyallaahu laa ilaaha illaa huwa 'alaihi tawakkaltu wa huwa rabbul 'arsyil 'azhiim.",
    "translation": "Cukuplah Allah bagiku. Tidak ada ilah yang berhak disembah kecuali Dia. Hanya kepada-Nya aku bertawakal, dan Dia adalah Rabb pemilik 'Arsy yang agung. (QS. At-Taubah: 129) Barangsiapa membacanya 7x pagi dan petang, Allah cukupkan baginya urusan dunia dan akhiratnya.",
    "repeat": 7
  },
  {
    "id": "pagi-10",
    "title": "Doa Perlindungan",
    "arabic": "اَللَّهُمَّ إِنِّيْ أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَاْلآخِرَةِ، اَللَّهُمَّ إِنِّيْ أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِيْنِيْ وَدُنْيَايَ وَأَهْلِيْ وَمَالِيْ اللَّهُمَّ اسْتُرْ عَوْرَاتِى وَآمِنْ رَوْعَاتِى. اَللَّهُمَّ احْفَظْنِيْ مِنْ بَيْنِ يَدَيَّ، وَمِنْ خَلْفِيْ، وَعَنْ يَمِيْنِيْ وَعَنْ شِمَالِيْ، وَمِنْ فَوْقِيْ، وَأَعُوْذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِيْ",
    "latin": "Allahumma innii as'alukal 'afwa wal 'aafiyata fid dunyaa wal aakhirah. Allahumma innii as'alukal 'afwa wal 'aafiyata fii diinii wa dunyaaya wa ahlii wa maalii. Allahumas tur 'auraatii wa aamin rau'aatii. Allahummahfazhnii min baini yadayya, wa min khalfii, wa 'an yamiinii wa 'an syimaalii, wa min fauqii, wa a'uudzu bi 'azhomatika an ughtaala min tahtii.",
    "translation": "Ya Allah, sesungguhnya aku memohon kebajikan dan keselamatan di dunia dan akhirat. Ya Allah, sesungguhnya aku memohon kebajikan dan keselamatan dalam agama, dunia, keluarga dan hartaku. Ya Allah, tutupilah auratku (aib dan sesuatu yang tidak layak dilihat orang) dan tenteramkanlah aku dari rasa takut. Ya Allah, peliharalah aku dari muka, belakang, kanan, kiri dan atasku. Aku berlindung dengan kebesaran-Mu, agar aku tidak disambar dari bawahku (oleh ular atau tenggelam dalam bumi dan lain-lain yang membuat aku jatuh).",
    "repeat": 1
  },
  {
    "id": "pagi-22",
    "title": "Perlindungan dari Kejahatan Diri & Syaitan",
    "arabic": "اَللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ فَاطِرَ السَّمَاوَاتِ وَالأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيْكَهُ، أَشْهَدُ أَنْ لاَ إِلَـهَ إِلاَّ أَنْتَ، أَعُوْذُ بِكَ مِنْ شَرِّ نَفْسِيْ، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِيْ سُوْءًا أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ",
    "latin": "Allahumma 'aalimal ghaibi wasy-syahaadah, faathiras samaawaati wal ardh, rabba kulli syai'in wa maliikah, asyhadu an laa ilaaha illaa anta, a'uudzu bika min syarri nafsii, wa min syarrisy syaithaani wa syirkihi, wa an aqtarifa 'alaa nafsii suu'an au ajurrahu ilaa muslim.",
    "translation": "Ya Allah, Yang Maha Mengetahui yang gaib dan yang nyata, Pencipta langit dan bumi, Rabb segala sesuatu dan Penguasanya. Aku bersaksi bahwa tidak ada ilah yang berhak disembah kecuali Engkau. Aku berlindung kepada-Mu dari kejahatan diriku, dari kejahatan syaitan dan ajakannya berbuat syirik, dan dari berbuat kejelekan atas diriku atau menimpakannya kepada seorang muslim. (HR. Tirmidzi dan Abu Dawud)",
    "repeat": 1
  },
  {
    "id": "pagi-11",
    "title": "Bismillah 3x",
    "arabic": "بِسْمِ اللَّهِ الَّذِى لاَ يَضُرُّ مَعَ اسْمِهِ شَىْءٌ فِى الأَرْضِ وَلاَ فِى السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ",
    "latin": "Bismillahilladzi laa yadhurru ma'asmihi syai'un fil ardhi wa laa fis samaa'i wa huwas samii'ul 'aliim.",
    "translation": "Dengan nama Allah yang bila disebut, segala sesuatu di bumi dan langit tidak akan berbahaya, Dia-lah Yang Maha Mendengar lagi Maha Mengetahui.",
    "repeat": 3
  },
  {
    "id": "pagi-12",
    "title": "Rida Allah, Islam, Nabi",
    "arabic": "رَضِيْتُ بِاللهِ رَبًّا، وَبِاْلإِسْلاَمِ دِيْنًا، وَبِمُحَمَّدٍ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا",
    "latin": "Radhiitu billaahi rabbaa, wa bil islaami diinaa, wa bi muhammadin shallallaahu 'alaihi wa sallama nabiyyaa.",
    "translation": "Aku ridha Allah sebagai Rabb, Islam sebagai agama dan Muhammad shallallahu 'alaihi wa sallam sebagai nabi.",
    "repeat": 3
  },
  {
    "id": "pagi-13",
    "title": "Doa Memohon Kebaikan",
    "arabic": "يَا حَيُّ يَا قَيُّوْمُ بِرَحْمَتِكَ أَسْتَغِيْثُ، وَأَصْلِحْ لِيْ شَأْنِيْ كُلَّهُ وَلاَ تَكِلْنِيْ إِلَى نَفْسِيْ طَرْفَةَ عَيْنٍ أَبَدًا",
    "latin": "Yaa hayyu yaa qayyuum birahmatika astaghiits, wa ashlih lii sya'nii kullahu wa laa takilnii ilaa nafsii tharfata 'ainin abadaa.",
    "translation": "Wahai Rabb Yang Maha Hidup, wahai Rabb Yang Berdiri Sendiri (tidak butuh segala sesuatu), dengan rahmat-Mu aku minta pertolongan, perbaikilah segala urusanku dan jangan diserahkan kepadaku sekali pun sekejap mata (tanpa mendapat pertolongan dariMu).",
    "repeat": 1
  },
  {
    "id": "pagi-14",
    "title": "Doa Fitrah Islam",
    "arabic": "أَصْبَحْنَا عَلَى فِطْرَةِ اْلإِسْلاَمِ وَعَلَى كَلِمَةِ اْلإِخْلاَصِ، وَعَلَى دِيْنِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِيْنَا إِبْرَاهِيْمَ، حَنِيْفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِيْنَ",
    "latin": "Ashbahnaa 'alaa fithratil islaam wa 'alaa kalimatil ikhlaash, wa 'alaa diini nabiyyinaa muhammadin shallallaahu 'alaihi wa sallam, wa 'alaa millati abiinaa ibraahiima haniifam muslimaw wa maa kaana minal musyrikiin.",
    "translation": "Di waktu pagi kami memegang agama Islam, kalimat ikhlas (kalimat syahadat), agama Nabi kami Muhammad shallallahu 'alaihi wa sallam, dan agama bapak kami Ibrahim, yang berdiri di atas jalan yang lurus, muslim dan tidak tergolong orang-orang musyrik.",
    "repeat": 1
  },
  {
    "id": "pagi-15",
    "title": "Tasbih Pagi",
    "arabic": "سُبْحَانَ اللهِ وَبِحَمْدِهِ",
    "latin": "Subhaanallaahi wa bihamdihi.",
    "translation": "Maha suci Allah, aku memuji-Nya.",
    "repeat": 100
  },
  {
    "id": "pagi-16",
    "title": "Tahlil",
    "arabic": "لاَ إِلَـهَ إِلاَّ اللهُ وَحْدَهُ لاَ شَرِيْكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيْرُ",
    "latin": "Laa ilaaha illallaahu wahdahuu laa syariika lahu, lahul mulku wa lahul hamdu wa huwa 'alaa kulli syai'in qadiir.",
    "translation": "Tidak ada ilah yang berhak disembah selain Allah semata, tidak ada sekutu bagiNya. Bagi-Nya kerajaan dan segala pujian. Dia-lah yang berkuasa atas segala sesuatu.",
    "repeat": 10
  },
  {
    "id": "pagi-17",
    "title": "Tasbih Khusus",
    "arabic": "سُبْحَانَ اللهِ وَبِحَمْدِهِ: عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ وَمِدَادَ كَلِمَاتِهِ",
    "latin": "Subhaanallaahi wa bihamdihi: 'adada khalqihi, wa ridhaa nafsihi, wa zinata 'arsyihi wa midaada kalimaatihi.",
    "translation": "Maha Suci Allah, aku memujiNya sebanyak makhluk-Nya, sejauh kerelaan-Nya, seberat timbangan 'Arsy-Nya dan sebanyak tinta tulisan kalimat-Nya.",
    "repeat": 3
  },
  {
    "id": "pagi-18",
    "title": "Doa Ilmu, Rizki, Amal",
    "arabic": "اَللَّهُمَّ إِنِّيْ أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلاً مُتَقَبَّلاً",
    "latin": "Allahumma innii as'aluka 'ilman naafi'an, wa rizqan thayyiban, wa 'amalan mutaqabbalan.",
    "translation": "Ya Allah, sungguh aku memohon kepada-Mu ilmu yang bermanfaat (bagi diriku dan orang lain), rizki yang halal dan amal yang diterima (di sisi-Mu dan mendapatkan ganjaran yang baik). (Setelah salam dari sholat subuh)",
    "repeat": 1
  },
  {
    "id": "pagi-19",
    "title": "Istighfar",
    "arabic": "أَسْتَغْفِرُ اللهَ وَأَتُوْبُ إِلَيْهِ",
    "latin": "Astaghfirullaaha wa atuubu ilaihi.",
    "translation": "Aku memohon ampun kepada Allah dan bertobat kepada-Nya.",
    "repeat": 100
  },
  {
    "id": "pagi-24",
    "title": "Shalawat Nabi",
    "arabic": "اَللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
    "latin": "Allahumma shalli wa sallim 'alaa nabiyyinaa muhammad.",
    "translation": "Ya Allah, limpahkanlah shalawat dan salam kepada Nabi kami Muhammad. (Barangsiapa bershalawat kepadaku 10x di pagi dan 10x di petang hari, ia akan mendapat syafaatku pada hari kiamat — HR. Thabrani)",
    "repeat": 10
  }
];

export const DZIKIR_PETANG: DzikirItem[] = [
  {
    "id": "petang-1",
    "title": "Ta'awudz",
    "arabic": "أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ",
    "latin": "A'uudzu billahi minasy-syaithaanir rajiim",
    "translation": "Aku berlindung kepada Allah dari godaan syaitan yang terkutuk.",
    "repeat": 1
  },
  {
    "id": "petang-2",
    "title": "Ayat Kursi",
    "quranRef": {
      "surah": 2,
      "ayahFrom": 255,
      "ayahTo": 255
    },
    "arabic": "اللَّهُ لاَ إِلَهَ إِلاَّ هُوَ الْحَيُّ الْقَيُّومُ، لاَ تَأْخُذُهُ سِنَةٌ وَلاَ نَوْمٌ، لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ، مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلاَّ بِإِذْنِهِ، يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ، وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلاَّ بِمَا شَاءَ، وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ، وَلَا يَئُودُهُ حِفْظُهُمَا، وَهُوَ الْعَلِيُّ الْعَظِيمُ",
    "latin": "Allahu laa ilaaha illa huwal hayyul qayyuum. Laa ta'khudzuhuu sinatuw wa laa nauum. Lahuu maa fis samaawaati wa maa fil ardh. Man dzal ladzii yasyfa'u 'indahuu illaa bi idznih. Ya'lamu maa baina aidiihim wa maa khalfahum. Wa laa yuhiithuuna bi syai'im min 'ilmihii illaa bi maa syaa'. Wasi'a kursiyyuhus samaawaati wal ardh. Wa laa ya'uuduhuu hifzhuhumaa wa huwal 'aliyyul 'azhiim.",
    "translation": "Allah, tidak ada ilah (yang berhak disembah) melainkan Dia, yang hidup kekal lagi terus menerus mengurus (makhluk-Nya). Dia tidak mengantuk dan tidak tidur. Kepunyaan-Nya apa yang di langit dan di bumi. Tiada yang dapat memberi syafa'at di sisi-Nya tanpa seizin-Nya. Dia mengetahui apa-apa yang di hadapan mereka dan di belakang mereka. Mereka tidak mengetahui apa-apa dari ilmu Allah melainkan apa yang dikehendaki-Nya. Kursi Allah meliputi langit dan bumi. Dia tidak merasa berat memelihara keduanya. Dan Dia Maha Tinggi lagi Maha besar. (QS. Al-Baqarah:255)",
    "repeat": 1
  },
  {
    "id": "petang-3",
    "title": "Al-Ikhlas",
    "quranRef": {
      "surah": 112,
      "ayahFrom": 1,
      "ayahTo": 4
    },
    "arabic": "بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ\nقُلْ هُوَ اللَّهُ أَحَدٌ ۝١ اللَّهُ الصَّمَدُ ۝٢ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝٣ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ ۝٤",
    "latin": "Qul huwallaahu ahad. Allaahush-shamad. Lam yalid wa lam yuulad. Wa lam yakun lahuu kufuwan ahad.",
    "translation": "Dengan menyebut nama Allah Yang Maha Pengasih lagi Maha Penyayang. Katakanlah: Dialah Allah, Yang Maha Esa. Allah adalah ilah yang bergantung kepada-Nya segala urusan. Dia tidak beranak dan tiada pula diperanakkan, dan tidak ada seorang pun yang setara dengan Dia. (QS. Al Ikhlas: 1-4)",
    "repeat": 3
  },
  {
    "id": "petang-4",
    "title": "Al-Falaq",
    "quranRef": {
      "surah": 113,
      "ayahFrom": 1,
      "ayahTo": 5
    },
    "arabic": "بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ\nقُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝١ مِن شَرِّ مَا خَلَقَ ۝٢ وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝٣ وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝٤ وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ ۝٥",
    "latin": "Qul a'uudzu birabbil falaq. Min syarri maa khalaq. Wa min syarri ghaasiqin idzaa waqab. Wa min syarrin naffaatsaati fil 'uqad. Wa min syarri haasidin idzaa hasad.",
    "translation": "Dengan menyebut nama Allah Yang Maha Pengasih lagi Maha Penyayang. Katakanlah: Aku berlindung kepada Rabb yang menguasai shubuh, dari kejahatan makhluk-Nya, dan dari kejahatan malam apabila telah gelap gulita, dan dari kejahatan-kejahatan wanita tukang sihir yang menghembus pada buhul-buhul, dan dari kejahatan orang yang dengki apabila ia dengki. (QS. Al Falaq: 1-5)",
    "repeat": 3
  },
  {
    "id": "petang-5",
    "title": "An-Naas",
    "quranRef": {
      "surah": 114,
      "ayahFrom": 1,
      "ayahTo": 6
    },
    "arabic": "بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ\nقُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝١ مَلِكِ النَّاسِ ۝٢ إِلَهِ النَّاسِ ۝٣ مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝٤ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝٥ مِنَ الْجِنَّةِ وَالنَّاسِ ۝٦",
    "latin": "Qul a'uudzu birabbin naas. Malikin naas. Ilaahin naas. Min syarril waswaasil khannaas. Alladzii yuwaswisu fii shuduurin naas. Minal jinnati wan naas.",
    "translation": "Dengan menyebut nama Allah Yang Maha Pengasih lagi Maha Penyayang. Katakanlah: Aku berlindung kepada Rabb manusia. Raja manusia. Sembahan manusia, dari kejahatan (bisikan) syaitan yang biasa bersembunyi, yang membisikkan (kejahatan) ke dalam dada manusia, dari jin dan manusia. (QS. An Naas: 1-6)",
    "repeat": 3
  },
  {
    "id": "petang-6",
    "title": "Doa Petang 1",
    "arabic": "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لاَ إِلَـهَ إِلاَّ اللهُ وَحْدَهُ لاَ شَرِيْكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيْرُ. رَبِّ أَسْأَلُكَ خَيْرَ مَا فِيْ هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوْذُ بِكَ مِنْ شَرِّ مَا فِيْ هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوْذُ بِكَ مِنَ الْكَسَلِ وَسُوْءِ الْكِبَرِ، رَبِّ أَعُوْذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ",
    "latin": "Amsainaa wa amsal mulku lillah. Walhamdulillah. Laa ilaaha illallaahu wahdahuu laa syariika lah. Lahul mulku wa lahul hamdu wa huwa 'alaa kulli syai'in qadiir. Rabbi as'aluka khaira maa fii haadzihil lailati wa khaira maa ba'dahaa. Wa a'uudzu bika min syarri maa fii haadzihil lailati wa syarri maa ba'dahaa. Rabbi a'uudzu bika minal kasali wa suu'il kibar. Rabbi a'uudzu bika min 'adzaabin fin naari wa 'adzaabin fil qabr.",
    "translation": "Kami telah memasuki waktu petang dan kerajaan hanya milik Allah, segala puji bagi Allah. Tidak ada ilah (yang berhak disembah) kecuali Allah semata, tiada sekutu bagi-Nya. Milik Allah kerajaan dan bagi-Nya pujian. Dia-lah Yang Mahakuasa atas segala sesuatu. Wahai Rabbku, aku mohon kepada-Mu kebaikan di malam ini dan kebaikan sesudahnya. Aku berlindung kepada-Mu dari kejahatan malam ini dan kejahatan sesudahnya. Wahai Rabbku, aku berlindung kepada-Mu dari kemalasan dan kejelekan di hari tua. Wahai Rabbku, aku berlindung kepada-Mu dari siksaan di neraka dan siksaan di alam kubur.",
    "repeat": 1
  },
  {
    "id": "petang-7",
    "title": "Doa Petang 2",
    "arabic": "اَللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوْتُ وَإِلَيْكَ الْمَصِيْرُ",
    "latin": "Allahumma bika amsainaa, wa bika ashbahnaa, wa bika nahyaa, wa bika namuutu wa ilaikal mashiir.",
    "translation": "Ya Allah, dengan rahmat dan pertolongan-Mu kami memasuki waktu petang, dan dengan rahmat dan pertolongan-Mu kami memasuki waktu pagi. Dengan rahmat dan pertolongan-Mu kami hidup dan dengan kehendak-Mu kami mati. Dan kepada-Mu tempat kembali (bagi semua makhluk).",
    "repeat": 1
  },
  {
    "id": "petang-8",
    "title": "Sayyidul Istighfar",
    "arabic": "اَللَّهُمَّ أَنْتَ رَبِّيْ لاَ إِلَـهَ إِلاَّ أَنْتَ، خَلَقْتَنِيْ وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوْذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوْءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوْءُ بِذَنْبِيْ فَاغْفِرْ لِيْ فَإِنَّهُ لاَ يَغْفِرُ الذُّنُوْبَ إِلاَّ أَنْتَ",
    "latin": "Allahumma anta rabbii laa ilaaha illaa anta, khalaqtanii wa ana 'abduka, wa ana 'alaa 'ahdika wa wa'dika mas tatha'tu. A'uudzu bika min syarri maa shana'tu. Abuu'u laka bi ni'matika 'alayya, wa abuu'u bi dzanbii faghfirlii fa innahuu laa yaghfirudz dzunuuba illaa anta.",
    "translation": "Ya Allah, Engkau adalah Rabbku, tidak ada ilah yang berhak disembah kecuali Engkau, Engkaulah yang menciptakanku. Aku adalah hamba-Mu. Aku akan setia pada perjanjianku pada-Mu (yaitu aku akan mentauhidkan-Mu) semampuku dan aku yakin akan janji-Mu (berupa surga untukku). Aku berlindung kepada-Mu dari kejelekan yang kuperbuat. Aku mengakui nikmat-Mu kepadaku dan aku mengakui dosaku. Oleh karena itu, ampunilah aku. Sesungguhnya tiada yang mengampuni dosa kecuali Engkau.",
    "repeat": 1
  },
  {
    "id": "petang-9",
    "title": "Syahadat & Persaksian",
    "arabic": "اَللَّهُمَّ إِنِّيْ أَمْسَيْتُ أُشْهِدُكَ وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلاَئِكَتَكَ وَجَمِيْعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللهُ لاَ إِلَـهَ إِلاَّ أَنْتَ وَحْدَكَ لاَ شَرِيْكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُوْلُكَ",
    "latin": "Allahumma innii amsaitu usyhiduka wa usyhidu hamalata 'arsyika, wa malaa'ikataka wa jamii'a khalqika, annaka antallahu laa ilaaha illaa anta wahdaka laa syariika laka, wa anna muhammadan 'abduka wa rasuuluka.",
    "translation": "Ya Allah, sesungguhnya aku di waktu petang ini mempersaksikan Engkau, malaikat yang memikul 'Arys-Mu, malaikat-malaikat dan seluruh makhluk-Mu, bahwa sesungguhnya Engkau adalah Allah, tiada ilah yang berhak disembah kecuali Engkau semata, tiada sekutu bagi-Mu dan sesungguhnya Muhammad adalah hamba dan utusan-Mu.",
    "repeat": 4
  },
  {
    "id": "petang-22",
    "title": "Syukur Nikmat",
    "arabic": "اَللَّهُمَّ مَا أَمْسَى بِيْ مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لاَ شَرِيْكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ",
    "latin": "Allahumma maa amsaa bii min ni'matin au bi ahadin min khalqika faminka wahdaka laa syariika lak, falakal hamdu wa lakasy syukru.",
    "translation": "Ya Allah, nikmat apa pun yang ada padaku atau pada salah seorang makhluk-Mu di petang ini, semuanya berasal dari-Mu semata, tiada sekutu bagi-Mu. Maka bagi-Mu segala puji dan bagi-Mu rasa syukur. (HR. Abu Dawud) Barangsiapa membacanya di petang hari, sungguh ia telah menunaikan syukur hari itu.",
    "repeat": 1
  },
  {
    "id": "petang-20",
    "title": "Keselamatan Badan & Indera",
    "arabic": "اَللَّهُمَّ عَافِنِيْ فِيْ بَدَنِيْ، اَللَّهُمَّ عَافِنِيْ فِيْ سَمْعِيْ، اَللَّهُمَّ عَافِنِيْ فِيْ بَصَرِيْ، لاَ إِلَـهَ إِلاَّ أَنْتَ. اَللَّهُمَّ إِنِّيْ أَعُوْذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوْذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لاَ إِلَـهَ إِلاَّ أَنْتَ",
    "latin": "Allahumma 'aafinii fii badanii, allahumma 'aafinii fii sam'ii, allahumma 'aafinii fii basharii, laa ilaaha illaa anta. Allahumma innii a'uudzu bika minal kufri wal faqri, wa a'uudzu bika min 'adzaabil qabri, laa ilaaha illaa anta.",
    "translation": "Ya Allah, selamatkanlah tubuhku. Ya Allah, selamatkanlah pendengaranku. Ya Allah, selamatkanlah penglihatanku. Tidak ada ilah yang berhak disembah kecuali Engkau. Ya Allah, sesungguhnya aku berlindung kepada-Mu dari kekufuran dan kefakiran. Aku berlindung kepada-Mu dari siksa kubur. Tidak ada ilah yang berhak disembah kecuali Engkau. (HR. Abu Dawud)",
    "repeat": 3
  },
  {
    "id": "petang-19",
    "title": "Hasbiyallah",
    "arabic": "حَسْبِيَ اللهُ لاَ إِلَـهَ إِلاَّ هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيْمِ",
    "latin": "Hasbiyallaahu laa ilaaha illaa huwa 'alaihi tawakkaltu wa huwa rabbul 'arsyil 'azhiim.",
    "translation": "Cukuplah Allah bagiku. Tidak ada ilah yang berhak disembah kecuali Dia. Hanya kepada-Nya aku bertawakal, dan Dia adalah Rabb pemilik 'Arsy yang agung. (QS. At-Taubah: 129) Barangsiapa membacanya 7x pagi dan petang, Allah cukupkan baginya urusan dunia dan akhiratnya.",
    "repeat": 7
  },
  {
    "id": "petang-10",
    "title": "Doa Perlindungan",
    "arabic": "اَللَّهُمَّ إِنِّيْ أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَاْلآخِرَةِ، اَللَّهُمَّ إِنِّيْ أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِيْنِيْ وَدُنْيَايَ وَأَهْلِيْ وَمَالِيْ اللَّهُمَّ اسْتُرْ عَوْرَاتِى وَآمِنْ رَوْعَاتِى. اَللَّهُمَّ احْفَظْنِيْ مِنْ بَيْنِ يَدَيَّ، وَمِنْ خَلْفِيْ، وَعَنْ يَمِيْنِيْ وَعَنْ شِمَالِيْ، وَمِنْ فَوْقِيْ، وَأَعُوْذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِيْ",
    "latin": "Allahumma innii as'alukal 'afwa wal 'aafiyata fid dunyaa wal aakhirah. Allahumma innii as'alukal 'afwa wal 'aafiyata fii diinii wa dunyaaya wa ahlii wa maalii. Allahumas tur 'auraatii wa aamin rau'aatii. Allahummahfazhnii min baini yadayya, wa min khalfii, wa 'an yamiinii wa 'an syimaalii, wa min fauqii, wa a'uudzu bi 'azhomatika an ughtaala min tahtii.",
    "translation": "Ya Allah, sesungguhnya aku memohon kebajikan dan keselamatan di dunia dan akhirat. Ya Allah, sesungguhnya aku memohon kebajikan dan keselamatan dalam agama, dunia, keluarga dan hartaku. Ya Allah, tutupilah auratku (aib dan sesuatu yang tidak layak dilihat orang) dan tenteramkanlah aku dari rasa takut. Ya Allah, peliharalah aku dari muka, belakang, kanan, kiri dan atasku. Aku berlindung dengan kebesaran-Mu, agar aku tidak disambar dari bawahku (oleh ular atau tenggelam dalam bumi dan lain-lain yang membuat aku jatuh).",
    "repeat": 1
  },
  {
    "id": "petang-21",
    "title": "Perlindungan dari Kejahatan Diri & Syaitan",
    "arabic": "اَللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ فَاطِرَ السَّمَاوَاتِ وَالأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيْكَهُ، أَشْهَدُ أَنْ لاَ إِلَـهَ إِلاَّ أَنْتَ، أَعُوْذُ بِكَ مِنْ شَرِّ نَفْسِيْ، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِيْ سُوْءًا أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ",
    "latin": "Allahumma 'aalimal ghaibi wasy-syahaadah, faathiras samaawaati wal ardh, rabba kulli syai'in wa maliikah, asyhadu an laa ilaaha illaa anta, a'uudzu bika min syarri nafsii, wa min syarrisy syaithaani wa syirkihi, wa an aqtarifa 'alaa nafsii suu'an au ajurrahu ilaa muslim.",
    "translation": "Ya Allah, Yang Maha Mengetahui yang gaib dan yang nyata, Pencipta langit dan bumi, Rabb segala sesuatu dan Penguasanya. Aku bersaksi bahwa tidak ada ilah yang berhak disembah kecuali Engkau. Aku berlindung kepada-Mu dari kejahatan diriku, dari kejahatan syaitan dan ajakannya berbuat syirik, dan dari berbuat kejelekan atas diriku atau menimpakannya kepada seorang muslim. (HR. Tirmidzi dan Abu Dawud)",
    "repeat": 1
  },
  {
    "id": "petang-11",
    "title": "Bismillah 3x",
    "arabic": "بِسْمِ اللَّهِ الَّذِى لاَ يَضُرُّ مَعَ اسْمِهِ شَىْءٌ فِى الأَرْضِ وَلاَ فِى السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ",
    "latin": "Bismillahilladzi laa yadhurru ma'asmihi syai'un fil ardhi wa laa fis samaa'i wa huwas samii'ul 'aliim.",
    "translation": "Dengan nama Allah yang bila disebut, segala sesuatu di bumi dan langit tidak akan berbahaya, Dia-lah Yang Maha Mendengar lagi Maha Mengetahui.",
    "repeat": 3
  },
  {
    "id": "petang-12",
    "title": "Rida Allah, Islam, Nabi",
    "arabic": "رَضِيْتُ بِاللهِ رَبًّا، وَبِاْلإِسْلاَمِ دِيْنًا، وَبِمُحَمَّدٍ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا",
    "latin": "Radhiitu billaahi rabbaa, wa bil islaami diinaa, wa bi muhammadin shallallaahu 'alaihi wa sallama nabiyyaa.",
    "translation": "Aku ridha Allah sebagai Rabb, Islam sebagai agama dan Muhammad shallallahu 'alaihi wa sallam sebagai nabi.",
    "repeat": 3
  },
  {
    "id": "petang-13",
    "title": "Doa Memohon Kebaikan",
    "arabic": "يَا حَيُّ يَا قَيُّوْمُ بِرَحْمَتِكَ أَسْتَغِيْثُ، وَأَصْلِحْ لِيْ شَأْنِيْ كُلَّهُ وَلاَ تَكِلْنِيْ إِلَى نَفْسِيْ طَرْفَةَ عَيْنٍ أَبَدًا",
    "latin": "Yaa hayyu yaa qayyuum birahmatika astaghiits, wa ashlih lii sya'nii kullahu wa laa takilnii ilaa nafsii tharfata 'ainin abadaa.",
    "translation": "Wahai Rabb Yang Maha Hidup, wahai Rabb Yang Berdiri Sendiri (tidak butuh segala sesuatu), dengan rahmat-Mu aku minta pertolongan, perbaikilah segala urusanku dan jangan diserahkan kepadaku sekali pun sekejap mata (tanpa mendapat pertolongan dariMu).",
    "repeat": 1
  },
  {
    "id": "petang-14",
    "title": "Doa Fitrah Islam",
    "arabic": "أَمْسَيْنَا عَلَى فِطْرَةِ اْلإِسْلاَمِ وَعَلَى كَلِمَةِ اْلإِخْلاَصِ، وَعَلَى دِيْنِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِيْنَا إِبْرَاهِيْمَ، حَنِيْفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِيْنَ",
    "latin": "Amsainaa 'alaa fithratil islaam wa 'alaa kalimatil ikhlaash, wa 'alaa diini nabiyyinaa muhammadin shallallaahu 'alaihi wa sallam, wa 'alaa millati abiinaa ibraahiima haniifam muslimaw wa maa kaana minal musyrikiin.",
    "translation": "Di waktu petang kami memegang agama Islam, kalimat ikhlas (kalimat syahadat), agama Nabi kami Muhammad shallallahu 'alaihi wa sallam, dan agama bapak kami Ibrahim, yang berdiri di atas jalan yang lurus, muslim dan tidak tergolong orang-orang musyrik.",
    "repeat": 1
  },
  {
    "id": "petang-15",
    "title": "Tasbih Petang",
    "arabic": "سُبْحَانَ اللهِ وَبِحَمْدِهِ",
    "latin": "Subhaanallaahi wa bihamdihi.",
    "translation": "Maha suci Allah, aku memuji-Nya.",
    "repeat": 100
  },
  {
    "id": "petang-16",
    "title": "Tahlil",
    "arabic": "لاَ إِلَـهَ إِلاَّ اللهُ وَحْدَهُ لاَ شَرِيْكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيْرُ",
    "latin": "Laa ilaaha illallaahu wahdahuu laa syariika lahu, lahul mulku wa lahul hamdu wa huwa 'alaa kulli syai'in qadiir.",
    "translation": "Tidak ada ilah yang berhak disembah selain Allah semata, tidak ada sekutu bagiNya. Bagi-Nya kerajaan dan segala pujian. Dia-lah yang berkuasa atas segala sesuatu.",
    "repeat": 10
  },
  {
    "id": "petang-17",
    "title": "Tasbih Khusus",
    "arabic": "سُبْحَانَ اللهِ وَبِحَمْدِهِ: عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ وَمِدَادَ كَلِمَاتِهِ",
    "latin": "Subhaanallaahi wa bihamdihi: 'adada khalqihi, wa ridhaa nafsihi, wa zinata 'arsyihi wa midaada kalimaatihi.",
    "translation": "Maha Suci Allah, aku memujiNya sebanyak makhluk-Nya, sejauh kerelaan-Nya, seberat timbangan 'Arsy-Nya dan sebanyak tinta tulisan kalimat-Nya.",
    "repeat": 3
  },
  {
    "id": "petang-18",
    "title": "Istighfar",
    "arabic": "أَسْتَغْفِرُ اللهَ وَأَتُوْبُ إِلَيْهِ",
    "latin": "Astaghfirullaaha wa atuubu ilaihi.",
    "translation": "Aku memohon ampun kepada Allah dan bertobat kepada-Nya.",
    "repeat": 100
  },
  {
    "id": "petang-23",
    "title": "Perlindungan dari Kejahatan Makhluk",
    "arabic": "أَعُوْذُ بِكَلِمَاتِ اللهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
    "latin": "A'uudzu bikalimaatillaahit taammaati min syarri maa khalaq.",
    "translation": "Aku berlindung dengan kalimat-kalimat Allah yang sempurna dari kejahatan makhluk yang Dia ciptakan. (HR. Muslim) Barangsiapa membacanya 3x di petang hari, tidak akan membahayakannya sengatan binatang berbisa pada malam itu.",
    "repeat": 3
  },
  {
    "id": "petang-24",
    "title": "Shalawat Nabi",
    "arabic": "اَللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
    "latin": "Allahumma shalli wa sallim 'alaa nabiyyinaa muhammad.",
    "translation": "Ya Allah, limpahkanlah shalawat dan salam kepada Nabi kami Muhammad. (Barangsiapa bershalawat kepadaku 10x di pagi dan 10x di petang hari, ia akan mendapat syafaatku pada hari kiamat — HR. Thabrani)",
    "repeat": 10
  }
];

export const INITIAL_YOUTUBE_IDS: Record<string, string> = {
  "pagi-1": "A-iLNqEUpDE",
  "pagi-2": "4RGIadu4K8o",
  "pagi-3": "gGsYgoMG3gk",
  "pagi-4": "MIlLhDCTuUY",
  "pagi-7": "5Qt7NG3pLTQ",
  "pagi-8": "9n1jELZa_4M",
  "pagi-9": "VEC4gO3jTtk",
  "pagi-10": "dQVriWKbnpY",
  "pagi-11": "FMurfUVkMEs",
  "pagi-12": "JTLzcEbavuM",
  "pagi-13": "txHH_6uqQ0o",
  "pagi-14": "MTWvybKiO0Y",
  "pagi-15": "Jrh26HCltfc",
  "pagi-16": "FUW4lwHdq8w",
  "pagi-17": "SjBMyrX7wP8",
  "pagi-18": "f6-qYQip7dU"
};
