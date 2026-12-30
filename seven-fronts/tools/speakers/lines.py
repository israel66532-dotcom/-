"""All lines of the speakers. id, event, speaker, text (spoken), sub (Hebrew subtitle when it differs from the text), when (a condition in ctx; '!m' means: not m). Arabic is written with all vowels."""
NOT_IRN = {'!m': 'irn'}
L = [
 # --- mission start, per theatre
 ('start_gaza', 'start', 'ops', 'הכוחות בעמדות סביב העוטף. קודם בונים הגנה, ורק אחר כך יוצאים קדימה. בהצלחה.', None, {'m': 'gaza'}),
 ('start_leb', 'start', 'ops', 'הגזרה הצפונית בידיים שלכם. השטח הררי, אז מתקדמים לאט ושומרים על האגפים.', None, {'m': 'leb'}),
 ('start_syr', 'start', 'spox', 'הבוקר זיהינו טורי שריון נעים לעבר רמת הגולן. הכוחות שלנו נערכים לעצור אותם.', None, {'m': 'syr'}),
 ('start_irq', 'start', 'ops', 'אתם רחוקים מהבית, וסופת חול בדרך. שמרו על הבסיס, משם הכול מתחיל.', None, {'m': 'irq'}),
 ('start_yem', 'start', 'spox', 'נתיב השיט בים סוף מותקף. המשימה שלנו: לפתוח אותו מחדש ולשמור על האוניות.', None, {'m': 'yem'}),
 ('start_home', 'start', 'pm', 'אזרחי ישראל, מחכה לנו לילה ארוך. היכנסו למרחבים המוגנים, וסמכו על מערך ההגנה.', None, {'m': 'home'}),
 ('start_irn', 'start', 'pm', 'הלילה יוצאים הכוחות שלנו למשימה הרחוקה ביותר. עם שלם עומד מאחוריהם.', None, {'m': 'irn'}),
 ('start_isr', 'start', 'anchor', 'מהדורה מיוחדת. שבע חזיתות נפתחו בבת אחת, והמשק כולו עובר לשעת חירום.', None, {'m': 'isr'}),
 # --- barrages
 ('barrage_1', 'barrage_first', 'ops', 'הרדאר מזהה הכנות לשיגור. כל הסוללות לכוננות, עכשיו.', None, None),
 ('barrage_2', 'barrage_first', 'spox', 'אנחנו צופים ירי לעבר העורף בדקות הקרובות. כשתופיע התרעה, נכנסים למרחב המוגן.', None, None),
 ('over_1', 'barrage_over', 'spox', 'המטח הסתיים. אפשר לצאת מהמרחב המוגן. תודה על הסבלנות ועל האחריות.', None, None),
 ('over_2', 'barrage_over', 'ops', 'השמיים נקיים. הסוללות נטענות מחדש. זה הזמן לתקן ולהתחזק.', None, None),
 ('clean_1', 'barrage_clean', 'ops', 'אפס פגיעות. כל מה ששוגר אלינו נעצר באוויר. עבודה יפה.', None, None),
 ('threat_1', 'enemy_threat', 'enemy', 'هَلْ ظَنَنْتُمْ أَنَّ السَّمَاءَ لَكُمْ؟ اِرْفَعُوا رُؤُوسَكُمْ. هَذِهِ لَيْسَتْ سِوَى البِدَايَةِ.', 'חשבתם שהשמיים שלכם? הרימו את הראש. זאת רק ההתחלה.', NOT_IRN),
 ('threat_2', 'enemy_threat', 'enemy', 'هَلْ عَدَدْتُمْ بَطَّارِيَّاتِكُمْ؟ أَنَا أَيْضًا عَدَدْتُهَا. هَذِهِ المَرَّةَ لَنْ تَكْفِيَكُمْ.', 'ספרתם את הסוללות שלכם? גם אני ספרתי. הפעם הן לא יספיקו לכם.', NOT_IRN),
 ('threat_3', 'enemy_threat', 'enemy', 'مَنَصَّاتُ الإِطْلَاقِ جَاهِزَةٌ. لِنَرَ كَمْ سَيَصْمُدُ دِفَاعُكُمْ.', 'המשגרים מוכנים. בואו נראה כמה זמן ההגנה שלכם תחזיק.', NOT_IRN),
 # --- the home front
 ('home_1', 'home_hit', 'anchor', 'בניין מגורים נפגע במטח האחרון. הדיירים היו במרחב המוגן, וכוחות ההצלה כבר במקום.', None, None),
 ('home_2', 'home_hit', 'pm', 'נפגעו הבתים שלנו, לא הרוח שלנו. כל בית שנהרס, אנחנו נבנה מחדש.', None, None),
 ('city_1', 'city_low', 'anchor', 'פגיעות קשות בעיר. תושבים רבים כבר מתארחים אצל משפחות בכל רחבי הארץ.', None, None),
 ('city_2', 'city_low', 'ops', 'העיר במצב קשה. צריך סוללת הגנה נוספת באזור, ומהר.', None, None),
 # --- fronts
 ('front_first', 'front_first', 'pm', 'החזית הראשונה הוכרעה. זאת רק ההתחלה, ואנחנו נמשיך עד שהשקט יחזור.', None, None),
 ('front_leb', 'front', 'spox', 'חזית הצפון הוכרעה. המשגרים שותקים, ותושבי הגליל יוכלו לחזור הביתה.', None, {'f': 'leb'}),
 ('front_syr', 'front', 'anchor', 'דיווח מהגולן: חזית סוריה הוכרעה, וטורי השריון של האויב נעצרו.', None, {'f': 'syr'}),
 ('front_gaza', 'front', 'spox', 'חזית עזה הוכרעה. מערך הרקטות הושמד, ובעוטף חוזרים לשגרה.', None, {'f': 'gaza'}),
 ('front_cells', 'front', 'ops', 'כל התאים החמושים נוטרלו. הצירים פתוחים, ואפשר להעביר כוחות לחזית הבאה.', None, {'f': 'cells'}),
 # --- American aid
 ('aid_ok', 'aid_approved', 'usa', 'Your request has been approved. The aid package leaves tonight. America stands with its friends.', 'הבקשה שלכם אושרה. חבילת הסיוע יוצאת הלילה. אמריקה עומדת לצד ידידיה.', None),
 ('aid_here', 'aid_arrived', 'usa', 'Our tanks are on the ground. Use them well, and bring everybody home safe.', 'הטנקים שלנו כבר בשטח. השתמשו בהם בחוכמה, והחזירו את כולם הביתה בשלום.', None),
 ('aid_late', 'aid_delayed', 'usa', 'Civilian homes were damaged. Until we understand what happened, the next shipment will have to wait.', 'בתי אזרחים נפגעו. עד שנבין מה קרה, המשלוח הבא יצטרך לחכות.', None),
 # --- economy
 ('econ_bad', 'economy_hurt', 'anchor', 'המשק תחת לחץ: מפעלים ונמלים מושבתים, וההכנסות יורדות מיום ליום.', None, None),
 ('econ_good', 'economy_ok', 'anchor', 'וסוף סוף חדשות טובות: הנמלים חוזרים לעבוד, והמדפים בחנויות שוב מלאים.', None, None),
 # --- the base
 ('base_1', 'base_attack', 'ops', 'הבסיס תחת אש! כל כוח פנוי חוזר להגנה, מיד!', None, None),
 ('base_2', 'base_attack', 'enemy', 'هَلْ تَسْمَعُونَ هَدِيرَ المُحَرِّكَاتِ؟ قُوَّاتِي صَارَتْ قُرْبَ البَوَّابَةِ.', 'שומעים את נהמת המנועים? הכוחות שלי כבר ליד השער.', NOT_IRN),
 # --- rank
 ('rank_1', 'rank', 'ops', 'המטה הכללי אישר: עליתם בדרגה. יכולות חדשות מחכות לכם על השולחן.', None, None),
 ('rank_2', 'rank', 'spox', 'ההישגים שלכם לא נעלמו מעיני הפיקוד. ברכות על הדרגה החדשה.', None, None),
 # --- the operation from afar (mission irn)
 ('op_launcher', 'op_launcher', 'ops', 'משגר בליסטי ראשון יצא מהמנהרה. יש בערך דקה לפגוע בו, לפני השיגור.', None, {'m': 'irn'}),
 ('op_jet_lost', 'op_jet_lost', 'ops', 'מטוס שלנו נפל, הנטישה הצליחה. שלחו חילוץ, לפני שהאויב יגיע לשם.', None, {'m': 'irn'}),
 ('op_pilot_saved', 'op_pilot_saved', 'spox', 'החילוץ הושלם בהצלחה. צוות המטוס עם הכוחות שלנו, בדרך הביתה.', None, {'m': 'irn'}),
 ('op_b2_ready', 'op_b2_ready', 'usa', 'Our bomber is cleared. You get one strike, so make it count.', 'המפציץ שלנו קיבל אישור. יש לכם תקיפה אחת, אז נצלו אותה היטב.', {'m': 'irn'}),
 ('op_site_down', 'op_site_down', 'ops', 'פגיעה מדויקת. האתר התת-קרקעי הושמד, ויש אישור מהאוויר.', None, {'m': 'irn'}),
 ('op_home_low', 'op_home_low', 'pm', 'העורף סופג אש כבדה. חייבים לסיים את המשימה עוד הלילה.', None, {'m': 'irn'}),
 # --- the Arabic-language channel (neutral war news; not in the mission of Iran, where people speak another language)
 ('ar_1', 'news_ar', 'arab', 'أَهْلًا بِكُمْ. القِتَالُ مُسْتَمِرٌّ فِي عِدَّةِ مَنَاطِقَ، وَلَا مُؤَشِّرَاتِ حَتَّى الآنَ عَلَى هُدْنَةٍ قَرِيبَةٍ.', 'שלום לכם. הלחימה נמשכת בכמה אזורים, ובינתיים אין סימנים להפוגה קרובה.', NOT_IRN),
 ('ar_2', 'news_ar', 'arab', 'يَعْمَلُ وُسَطَاءُ عَلَى فَتْحِ مَمَرٍّ إِنْسَانِيٍّ، وَيَدْرُسُ الطَّرَفَانِ الاِقْتِرَاحَ.', 'מתווכים פועלים לפתיחת מסדרון הומניטרי, ושני הצדדים בוחנים את ההצעה.', NOT_IRN),
 ('ar_3', 'news_ar', 'arab', 'أَمْضَتْ عَائِلَاتٌ مِنَ الجَانِبَيْنِ لَيْلَةً أُخْرَى فِي المَلَاجِئِ. نَتَمَنَّى السَّلَامَةَ لِلْجَمِيعِ.', 'משפחות משני הצדדים עברו עוד לילה במקלטים. אנחנו מאחלים לכולם ביטחון ושלום.', NOT_IRN),
 ('ar_front', 'front', 'arab', 'تَقَارِيرُ مِنَ المَيْدَانِ: هَدَأَتِ المَعَارِكُ فِي إِحْدَى الجَبَهَاتِ، وَالسُّكَّانُ يَعُودُونَ إِلَى بُيُوتِهِمْ.', 'דיווחים מהשטח: הקרבות נרגעו באחת החזיתות, והתושבים חוזרים לבתיהם.', NOT_IRN),
 ('ar_over', 'barrage_over', 'arab', 'تَوَقَّفَ إِطْلَاقُ الصَّوَارِيخِ قَبْلَ قَلِيلٍ، وَفِرَقُ الإِسْعَافِ تَتَفَقَّدُ الأَحْيَاءَ السَّكَنِيَّةَ.', 'ירי הטילים פסק לפני זמן קצר, וצוותי ההצלה בודקים את שכונות המגורים.', NOT_IRN),
 ('ar_truce', 'ceasefire', 'arab', 'أَنْبَاءٌ عَنِ اتِّفَاقٍ وَشِيكٍ عَلَى وَقْفِ إِطْلَاقِ النَّارِ. سَنُوَافِيكُمْ بِالتَّفَاصِيلِ فَوْرَ وُرُودِهَا.', 'ידיעות על הסכם קרוב להפסקת אש. נעדכן אתכם בפרטים ברגע שיגיעו.', NOT_IRN),
 # --- speeches from the big desk (longer, another room, slow push of the camera: SCENE)
 ('pm_war', 'address_war', 'pm', 'אני פונה אל כל בית בישראל. היום נכפתה עלינו מלחמה שלא רצינו בה. היא לא תהיה קלה, אבל לא נעצור, עד שכל ילד במדינה הזאת יישן בשקט.', None, None),
 ('pm_hard', 'city_low', 'pm', 'יש ימים שבהם הלב כבד, והיום הוא יום כזה. ראיתי את הבתים שנפגעו, ודיברתי עם המשפחות. אנחנו לא נשאיר אף אחד מאחור.', None, None),
 ('pm_after', 'barrage_heavy', 'pm', 'המטח הכבד הזה נועד לשבור אותנו. הוא לא הצליח. המשיכו לשמוע להנחיות, כי המשמעת שלכם מצילה חיים.', None, None),
 ('pm_res', 'address_reserve', 'pm', 'למשרתות ולמשרתים במילואים: השארתם בבית ילדים, עבודה וחיים שלמים, ובאתם. מדינה שלמה נשענת עליכם. אני אומר לכם היום: תודה.', None, None),
 ('pm_warn', 'big_attack', 'pm', 'עכשיו אני מדבר אל מי שיורה עלינו. קיבלתם הזדמנות אחרונה להניח את הנשק. מהרגע הזה כל משגר הוא מטרה, ולא יהיה לכם איפה להסתתר.', None, None),
 ('pm_front', 'front', 'pm', 'למי שעוד יורה עלינו, אני אומר: החזית הזאת נגמרה, וגם האחרות ייגמרו. תסתכלו מה נשאר מהמשגרים שלכם, ותעצרו עכשיו.', None, None),
 ('us_aid', 'aid_approved', 'usa', 'The first cargo planes are already in the air. They carry interceptors, armor, and medical supplies for our friends. We gave our word, and today we are keeping it.', 'מטוסי המטען הראשונים כבר באוויר. הם נושאים מיירטים, שריון וציוד רפואי לידידים שלנו. נתנו את המילה שלנו, והיום אנחנו מקיימים אותה.', None),
 ('us_iran', 'warn_iran', 'usa', 'I have a message for the leaders in Tehran. Stop the launches, and come back to the table. If you choose to go on, the United States will answer, and you will not like the answer.', 'יש לי מסר למנהיגים בטהרן. הפסיקו את השיגורים, וחזרו לשולחן השיחות. אם תבחרו להמשיך, ארצות הברית תגיב, והתגובה לא תמצא חן בעיניכם.', None),
 # --- bulletins of the news channel "Migdalor" (opening, studio with a picture wall, reporter in the street: BULLETIN)
 ('nb_war1', 'news_war', 'man', 'זהו מבזק מיוחד של מגדלור. המלחמה החלה. הצבא מגייס מילואים, והציבור מתבקש להישאר קרוב למרחב המוגן.', None, None),
 ('nb_war2', 'news_war', 'anchor', 'אנחנו פותחים משדר מיוחד. הקרבות החלו, ומערכות ההגנה נפרסו ליד הערים. נעדכן אתכם בכל התפתחות.', None, None),
 ('nb_town1', 'news_town', 'field', 'אני עומדת ברחוב שנפגע לפני דקות ספורות. חלונות רבים נופצו, אבל התושבים היו במרחב המוגן. צוותי החילוץ עוברים מבית לבית.', None, None),
 ('nb_town2', 'news_town', 'man', 'פגיעה ישירה בשכונת מגורים. לפי הדיווחים הראשונים, התושבים הספיקו להיכנס למרחב המוגן. הכתבת שלנו בדרך למקום.', None, None),
 ('nb_town3', 'news_town', 'field', 'כאן התושבים כבר מנקים את הרחוב. שכנים מביאים מים ואוכל, והחשמל צפוי לחזור בשעות הקרובות.', None, None),
 ('nb_econ', 'news_econ', 'anchor', 'נתונים מדאיגים מהמשק: ההכנסות ירדו בחדות, והנמלים עובדים רק בחלקם. כל מתקן שיתוקן יחזיר חלק מההכנסות.', None, None),
 ('nb_rig', 'news_sea', 'man', 'אסדת גז מול החוף נפגעה. ההפקה נעצרה עד סוף התיקון, וכוחות הים מאבטחים את האזור.', None, {'k': 'crig'}),
 ('nb_ship', 'news_sea', 'anchor', 'ספינת סוחר הותקפה בדרכה לנמל. אנשי הצוות בטוחים, אבל המטען מתעכב. הספינות הבאות יפליגו בליווי.', None, {'k': 'ship'}),
 ('nb_front', 'news_front', 'man', 'עכשיו זה רשמי: אחת החזיתות הוכרעה. אחרי קרבות ממושכים הכוחות מחזיקים בשטח, ובשאר החזיתות הלחימה נמשכת.', None, None),
 ('nb_demo', 'demo', 'field', 'אני כאן ברחוב קפלן. סביבי אלפי אנשים עם שלטים ותופים, והם קוראים למרי אזרחי. לא רחוק מכאן עומדים גם אנשים שחושבים אחרת.', None, None),
 # --- the demonstration in Kaplan street, reported without taking a side
 ('demo_1', 'demo', 'anchor', 'אלפי אנשים מפגינים עכשיו ברחוב קפלן בתל אביב, וקוראים למרי אזרחי. ההפגנה מתנהלת ללא עימותים.', None, None),
 ('demo_2', 'demo', 'anchor', 'ההפגנה בקפלן נמשכת. המארגנים קוראים למרי אזרחי, ואחרים מבקשים לחכות עם המחאה לסוף המלחמה.', None, None),
 # --- the end
 ('win_1', 'victory', 'pm', 'ניצחנו. לחיילות ולחיילים שלנו: מדינה שלמה אומרת לכם הלילה תודה.', None, None),
 ('win_2', 'victory', 'anchor', 'זה רשמי: המערכה הסתיימה בניצחון. ברחובות כבר יוצאים לחגוג.', None, None),
 ('lose_1', 'defeat', 'ops', 'איבדנו את המפקדה. נסוגים, מתארגנים מחדש, וחוזרים חזקים יותר.', None, None),
 ('lose_2', 'defeat', 'enemy', 'لَقَدْ حَذَّرْتُكُمْ. هَذَا المَكَانُ لِي الآنَ.', 'הזהרתי אתכם. המקום הזה שלי עכשיו.', NOT_IRN),
 ('truce_1', 'ceasefire', 'anchor', 'גורמים מדיניים מעריכים: הפסקת אש בתוך דקות. בצבא מבקשים לא להוריד את הכוננות.', None, None),
 ('truce_2', 'ceasefire', 'usa', 'We are very close to a ceasefire. Hold on just a little longer.', 'אנחנו קרובים מאוד להפסקת אש. החזיקו מעמד עוד קצת.', None),
]
# name, role, line under the picture; `sp` is the gender for the Hebrew reader (1 man, 2 woman)
WHO = {
 'pm':     dict(name='אלעזר גלמון', role='ראש הממשלה', place='לשכת ראש הממשלה', sp=1, lang='he'),
 'usa':    dict(name="הרלן ויטקום", role='נשיא ארצות הברית', place='וושינגטון', sp=1, lang='en', tr='אנגלית'),
 'spox':   dict(name='סא"ל יערה שדמון', role='דוברת הצבא', place='חדר התדרוכים', sp=2, lang='he'),
 'ops':    dict(name='רס"ן איתם גלבר', role='קצין חדר המבצעים', place='חדר המבצעים', sp=1, lang='he'),
 'man': dict(name='אורן שקדיה', role='מגיש מגדלור חדשות', place='שידור חי', sp=1, lang='he'),
 'field': dict(name='עלמה ענברים', role='כתבת מגדלור בשטח', place='מהשטח', sp=2, lang='he'),
 'anchor': dict(name='דפנה כרמלין', role='מגישת מגדלור חדשות', place='שידור חי', sp=2, lang='he'),
 'arab':   dict(name='נדים וסלאן', role='מגיש בערוץ בערבית', place='ערוץ אל־מינא', sp=1, lang='ar', tr='ערבית'),
 'enemy':  dict(name='"העורב"', role='מפקד כוחות האויב', place='שידור פיראטי', sp=1, lang='ar', tr='ערבית'),
}

# People in the street, voice only: id, place (beach, market, street, alert, safe), voices to blend, speed, semitones, text. Heard near the camera (src/street.js).
S = [
 ('beach_1', 'beach', {'shira': .6, 'maya': .4}, 1.05, .6, 'המים היום פשוט מושלמים. בואו, נכנסים!'),
 ('beach_2', 'beach', {'ethan': .7, 'david': .3}, 1.0, 0, 'מישהו ראה את הכובע שלי? הוא היה פה לפני רגע.'),
 ('beach_3', 'beach', {'daniel': .6, 'adam': .4}, 1.08, 1, 'ארטיק! קרטיב! קר, קר, קר!'),
 ('market_1', 'market', {'david': .7, 'adam': .3}, 1.1, -.8, 'עגבניות טריות, במחיר טוב! בואו, תטעמו.'),
 ('market_2', 'market', {'lily': .5, 'noa': .5}, .98, -1, 'שתי חלות ולחם שחור, בבקשה. ואיך הילדים?'),
 ('street_1', 'street', {'michael': .5, 'ethan': .5}, 1.02, .5, 'אז מה, נפגשים בערב? אני מביא את האוכל.'),
 ('street_2', 'street', {'sara': .6, 'emma': .4}, 1.05, 0, 'מה שלום סבתא? תמסרו לה חיבוק ממני.'),
 ('safe_1', 'safe', {'noa': .6, 'yael': .4}, 1.0, 0, 'נגמר. אפשר לצאת. כולם בסדר?'),
 ('safe_2', 'safe', {'jonathan': .6, 'david': .4}, .95, -1, 'אוף. טוב, הקפה שלי בטח כבר התקרר.'),
 ('safe_3', 'safe', {'emma': .7, 'lily': .3}, 1.05, .8, 'אימא, אנחנו בסדר. כן, כולנו. נדבר עוד מעט.'),
 ('alert_1', 'alert', {'adam': .5, 'ethan': .5}, 1.12, 1, 'כולם למרחב המוגן! מהר, מהר!'),
 ('alert_2', 'alert', {'tamar': .6, 'sara': .4}, 1.08, .8, 'ילדים, למרחב המוגן. ביחד, הכול בסדר.'),
 ('alert_3', 'alert', {'daniel': .5, 'ariel': .5}, 1.12, .4, 'עזבו הכול, למרחב המוגן!'),
 ('alert_4', 'alert', {'maya': .5, 'shira': .5}, 1.1, 0, 'בואו, תנו לי יד. יש לנו זמן.'),
]
SCENE = {**{k: 'pm2' for k in ('pm_war', 'pm_hard', 'pm_after', 'pm_res', 'pm_warn', 'pm_front')}, 'us_aid': 'usa2', 'us_iran': 'usa2'}
# bulletins open with the lighthouse and carry a line under the picture; WALL: the picture on the studio wall, or the place behind the reporter
BULLETIN = {'nb_war1': 'המלחמה החלה', 'nb_war2': 'משדר מיוחד', 'nb_town1': 'פגיעה בשכונת מגורים', 'nb_town2': 'פגיעה בשכונת מגורים', 'nb_town3': 'אחרי הפגיעה', 'nb_econ': 'ירידה בהכנסות המשק',
 'nb_rig': 'אסדת גז נפגעה', 'nb_ship': 'ספינת סוחר הותקפה', 'nb_front': 'הכרעה באחת החזיתות', 'nb_demo': 'הפגנה בקפלן'}
WALL = {'nb_war1': 'war', 'nb_war2': 'war', 'nb_town1': 'street', 'nb_town2': 'town', 'nb_town3': 'street', 'nb_econ': 'econ', 'nb_rig': 'rig', 'nb_ship': 'ship', 'nb_front': 'front', 'nb_demo': 'crowd',
 'start_isr': 'war', 'home_1': 'town', 'city_1': 'town', 'front_syr': 'front', 'econ_bad': 'econ', 'econ_good': 'news', 'demo_1': 'crowd', 'demo_2': 'crowd', 'win_2': 'news', 'truce_1': 'news'}
SCENE |= {id: who + '2' for id, _, who, *_ in L if id in WALL}
