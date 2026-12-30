"""All lines of the speakers. id, event, speaker, text (spoken), sub (Hebrew subtitle when it differs from the text), when (a condition in ctx)."""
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
 ('threat_1', 'enemy_threat', 'enemy', 'חשבתם שהשמיים שלכם? הרימו את הראש. זה רק מתחיל.', None, None),
 ('threat_2', 'enemy_threat', 'enemy', 'ספרתם את הסוללות שלכם? גם אני ספרתי. הפעם הן לא יספיקו.', None, None),
 ('threat_3', 'enemy_threat', 'enemy', 'המשגרים שלי מוכנים. בואו נראה כמה זמן ההגנה שלכם תחזיק.', None, None),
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
 ('base_2', 'base_attack', 'enemy', 'אתם שומעים את המנועים? הכוחות שלי כבר ליד השער.', None, None),
 # --- rank
 ('rank_1', 'rank', 'ops', 'המטה הכללי אישר: עליתם בדרגה. יכולות חדשות מחכות לכם על השולחן.', None, None),
 ('rank_2', 'rank', 'spox', 'ההישגים שלכם לא נעלמו מעיני הפיקוד. ברכות על הדרגה החדשה.', None, None),
 # --- the operation from afar (mission irn)
 ('op_launcher', 'op_launcher', 'ops', 'משגר בליסטי ראשון יצא מהמנהרה. יש לכם בערך דקה לפגוע בו, לפני השיגור.', None, {'m': 'irn'}),
 ('op_jet_lost', 'op_jet_lost', 'ops', 'מטוס שלנו נפל, הנטישה הצליחה. שלחו צוות חילוץ, לפני שהאויב יגיע לשם.', None, {'m': 'irn'}),
 ('op_pilot_saved', 'op_pilot_saved', 'spox', 'החילוץ הושלם בהצלחה. צוות המטוס כבר עם הכוחות שלנו, בדרך הביתה.', None, {'m': 'irn'}),
 ('op_b2_ready', 'op_b2_ready', 'usa', 'Our bomber is cleared. You get one strike, so make it count.', 'המפציץ שלנו קיבל אישור. יש לכם תקיפה אחת, אז נצלו אותה היטב.', {'m': 'irn'}),
 ('op_site_down', 'op_site_down', 'ops', 'פגיעה מדויקת. האתר התת-קרקעי הושמד, ויש אישור מהאוויר.', None, {'m': 'irn'}),
 ('op_home_low', 'op_home_low', 'pm', 'העורף סופג אש כבדה. חייבים לסיים את המשימה עוד הלילה.', None, {'m': 'irn'}),
 # --- the end
 ('win_1', 'victory', 'pm', 'ניצחנו. לחיילות ולחיילים שלנו: מדינה שלמה אומרת לכם הלילה תודה.', None, None),
 ('win_2', 'victory', 'anchor', 'זה רשמי: המערכה הסתיימה בניצחון. ברחובות כבר יוצאים לחגוג.', None, None),
 ('lose_1', 'defeat', 'ops', 'איבדנו את המפקדה. נסוגים, מתארגנים מחדש, וחוזרים חזקים יותר.', None, None),
 ('lose_2', 'defeat', 'enemy', 'הזהרתי אתכם. עכשיו המקום הזה שלי.', None, None),
 ('truce_1', 'ceasefire', 'anchor', 'גורמים מדיניים מעריכים: הפסקת אש בתוך דקות. בצבא מבקשים לא להוריד את הכוננות.', None, None),
 ('truce_2', 'ceasefire', 'usa', 'We are very close to a ceasefire. Hold on just a little longer.', 'אנחנו קרובים מאוד להפסקת אש. החזיקו מעמד עוד קצת.', None),
]
# name, role, line under the picture; `sp` is the gender for the Hebrew reader (1 man, 2 woman)
WHO = {
 'pm':     dict(name='אלעזר גלמון', role='ראש הממשלה', place='לשכת ראש הממשלה', sp=1, lang='he'),
 'usa':    dict(name="הרלן ויטקום", role='נשיא ארצות הברית', place='וושינגטון', sp=1, lang='en'),
 'spox':   dict(name='סא"ל יערה שדמון', role='דוברת הצבא', place='חדר התדרוכים', sp=2, lang='he'),
 'ops':    dict(name='רס"ן איתם גלבר', role='קצין חדר המבצעים', place='חדר המבצעים', sp=1, lang='he'),
 'anchor': dict(name='דפנה כרמלין', role='מגישת מגדלור חדשות', place='שידור חי', sp=2, lang='he'),
 'enemy':  dict(name='"העורב"', role='מפקד כוחות האויב', place='שידור פיראטי', sp=1, lang='he'),
}
