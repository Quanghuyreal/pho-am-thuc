/** Mỗi dòng: tên | tên gốc | quốc gia | khuôn hình | nguyên liệu chính. Xem dishes.ts để biết cách đọc. */
export const TRUNG_DONG_CHAU_PHI = {
  binhDan: `
Bánh mì vòng mè|Simit|Thổ Nhĩ Kỳ|banh|bot,me
Đậu tằm hầm|Ful medames|Ai Cập|to|dau,chanh,oliu
Viên đậu gà chiên|Falafel|Ai Cập|khay|dauga,rau,me
Sốt đậu gà nghiền|Hummus|Liban|to|dauga,oliu,me
Bánh đậu chiên|Akara|Nigeria|khay|dau,ot,hanh
Cà tím nghiền|Baba ganoush|Liban|to|catim,me,oliu
Bánh mì cỏ xạ hương|Manakish|Liban|pizza|bot,la,me
Chuối chiên cay|Kelewele|Ghana|khay|chuoi,ot,gung
Súp đậu lăng đỏ|Mercimek çorbası|Thổ Nhĩ Kỳ|to|dau,chanh,carot
Cơm mì đậu lăng|Koshari|Ai Cập|to|com,mi,dauga
Xa lát mùi tây|Tabbouleh|Liban|to|rau,cachua,luami
Bánh kếp nghìn lỗ|Baghrir|Maroc|cuon|bot,bo_sua,matong
Xa lát bánh mì giòn|Fattoush|Liban|to|rau,cachua,bot
Đậu ngô hầm|Githeri|Kenya|noi|ngo,dau,cachua
Bột ngô và cải xào|Ugali na sukuma wiki|Kenya|dia|ngo,rau,cachua
Trứng xào cà chua ớt|Menemen|Thổ Nhĩ Kỳ|chao|trung,cachua,otchuong
Trứng sốt cà chua|Shakshuka|Tunisia|chao|trung,cachua,ot
Bánh dẹt nhân rau|Gözleme|Thổ Nhĩ Kỳ|cuon|bot,rau,phomai
Trứng chiên rau thơm|Kuku sabzi|Iran|chao|trung,rau,hatdieu
Đậu hầm dầu cọ|Red red|Ghana|noi|dau,chuoi,ot
Bánh trứng chiên giòn|Brik|Tunisia|dia|trung,ca,bot
Bánh xếp lá Yemen|Malawach|Yemen|cuon|bot,trung,cachua
Rau đậu cay|Chakalaka|Nam Phi|to|dau,carot,ot
Bánh mì trứng cà tím|Sabich|Israel|banhmi|trung,catim,me
Đậu gà hầm cay|Shiro wat|Ethiopia|noi|dauga,ot,bot
Bánh trứng cuốn Uganda|Rolex|Uganda|cuon|trung,bot,cachua
Súp mì rau thơm|Ash reshteh|Iran|to|mi,rau,dau
Súp cà chua đậu gà|Harira|Maroc|to|cachua,dauga,cuu
Rau đay nấu tỏi|Molokhia|Ai Cập|to|rau,toi,ga
Bánh dẹt thịt băm|Lahmacun|Thổ Nhĩ Kỳ|pizza|bo,cachua,la
Bánh mì nhồi thịt|Hawawshi|Ai Cập|banhmi|bo,ot,hanh
Thịt bò lúa mì chiên|Kibbeh|Liban|khay|bo,luami,hatdieu
Cơm cà chua Tây Phi|Jollof rice|Nigeria|dia|com,cachua,ot
Cơm đậu lá cao lương|Waakye|Ghana|la|com,dau,trung
Bánh mì cà ri|Bunny chow|Nam Phi|banhmi|cari,cuu,khoai
Xiên bò cay|Suya|Nigeria|xien|bo,ot,hanh
Xúc xích cừu cay|Merguez|Algeria|vi|xucxich,ot
Xúc xích xoắn Nam Phi|Boerewors|Nam Phi|vi|xucxich,ngo
Bánh mì cuốn thịt nướng|Shawarma|Liban|cuon|ga,rau,me
Thịt nướng trục đứng|Döner kebap|Thổ Nhĩ Kỳ|banhmi|cuu,rau,cachua`,
  trungLuu: `
Lá nho cuốn cơm|Yaprak sarma|Thổ Nhĩ Kỳ|dia|la,com,chanh
Gà sốt hành chanh|Poulet yassa|Senegal|dia|ga,hanh,chanh
Cà tím nhồi thịt|Karnıyarık|Thổ Nhĩ Kỳ|dia|catim,bo,cachua
Bánh thuyền phô mai thịt|Pide|Thổ Nhĩ Kỳ|pizza|bot,phomai,bo
Súp đậu phộng gà|Nkatenkwan|Ghana|to|ga,dau,cachua
Sủi cảo sữa chua|Mantı|Thổ Nhĩ Kỳ|to|bot,cuu,bo_sua
Thịt băm nướng trứng|Bobotie|Nam Phi|thoto|bo,trung,cari
Súp hạt dưa|Egusi|Nigeria|to|rau,ca,ot
Lá đắng hầm đậu phộng|Ndolé|Cameroon|noi|rau,tom,dau
Lúa mì hầm thịt|Harees|Các Tiểu vương quốc Ả Rập Thống nhất|to|luami,ga,bo_sua
Gà xiên sữa chua|Shish tawook|Liban|xien|ga,chanh,toi
Thịt hầm sốt đậu phộng|Mafé|Mali|noi|bo,dau,carot
Gà hầm hũ sành|Kedjenou|Bờ Biển Ngà|noi|ga,catim,cachua
Couscous bảy loại rau|Couscous bidaoui|Maroc|noi|luami,carot,rau
Canh thịt nghiền|Abgoosht|Iran|thoto|cuu,dauga,khoai
Gà nướng quả sumac|Musakhan|Palestine|dia|ga,hanh,bot
Gà hầm cay Ethiopia|Doro wat|Ethiopia|noi|ga,trung,ot
Cơm lật ngược|Maqluba|Palestine|noi|com,catim,ga
Couscous cá|Couscous au poisson|Tunisia|noi|luami,ca,ot
Cơm cá Senegal|Thieboudienne|Senegal|dia|com,ca,carot
Cơm gà quả mọng|Zereshk polo|Iran|dia|com,ga,luu
Gà hầm chanh muối|Tajine djaj|Maroc|tagine|ga,chanh,oliu
Thịt xiên băm Ba Tư|Koobideh|Iran|xien|bo,com,cachua
Thịt xiên Adana|Adana kebap|Thổ Nhĩ Kỳ|xien|cuu,ot,hanh
Thịt hầm rau thơm|Ghormeh sabzi|Iran|noi|cuu,rau,dau
Gà nướng ớt Mozambique|Frango piri-piri|Mozambique|vi|ga,ot,chanh
Bò xào bơ cay|Tibs|Ethiopia|chao|bo,ot,hanh
Thịt hầm nồi gang|Potjiekos|Nam Phi|noi|cuu,khoai,carot
Kebab sốt sữa chua|İskender kebap|Thổ Nhĩ Kỳ|dia|cuu,cachua,bo_sua
Gà hầm lựu óc chó|Fesenjan|Iran|noi|ga,luu,hatdieu
Thịt nướng than Kenya|Nyama choma|Kenya|vi|cuu,cachua,muoi
Cơm thịt Ả Rập|Kabsa|Ả Rập Xê Út|khay|com,cuu,hatdieu
Bồ câu nhồi lúa|Hamam mahshi|Ai Cập|dia|ga,luami,la
Bánh nướng gà hạnh nhân|Pastilla|Maroc|banh|ga,hatdieu,bot
Cừu hầm mận khô|Tajine barkouk|Maroc|tagine|cuu,man,me`,
  sangTrong: `
Bò sống bơ cay|Kitfo|Ethiopia|dia|bo,ot,bo_sua
Cá chép nướng Baghdad|Masgouf|Iraq|vi|ca,chanh,cachua
Cừu hầm hũ đất|Tanjia|Maroc|thoto|cuu,toi,chanh
Cơm cừu ủ khói|Mandi|Yemen|khay|com,cuu,hatdieu
Cua sốt cà ri dừa|Caril de caranguejo|Mozambique|noi|cua,dua,cari
Cừu hầm trên cà tím nghiền|Hünkar beğendi|Thổ Nhĩ Kỳ|dia|cuu,catim,sot
Cơm tôm vùng Vịnh|Machboos rubyan|Bahrain|khay|com,tom,cachua
Cá mú vùng Vịnh nướng|Hammour mashwi|Các Tiểu vương quốc Ả Rập Thống nhất|vi|ca,chanh,la
Đùi cừu quay chậm|Kuzu tandır|Thổ Nhĩ Kỳ|vi|cuu,khoai,la
Cừu cơm đậu thì là|Baghali polo ba mahiche|Iran|dia|cuu,com,thila
Thăn bò xiên nghệ tây|Kabab barg|Iran|xien|bo,com,cachua
Tôm hổ nướng bơ tỏi|Camarão tigre grelhado|Mozambique|vi|tom,bo_sua,toi
Sườn cừu nướng Ba Tư|Shishlik|Iran|xien|cuu,chanh,hanh
Cừu ủ hố cát|Zarb|Jordan|la|cuu,carot,khoai
Đà điểu áp chảo|Volstruisfilet|Nam Phi|chao|dadieu,nam,sot
Cừu Karoo nướng|Karoo lam|Nam Phi|vi|cuu,la,toi
Cơm nạm ngọc|Javaher polow|Iran|khay|com,luu,hatdieu
Cừu ủ lá chuối Oman|Shuwa|Oman|la|cuu,ot,la
Cừu cơm sốt sữa chua khô|Mansaf|Jordan|khay|cuu,com,hatdieu
Hàu vịnh Walvis|Walvis Bay oysters|Namibia|khay|hau,chanh
Tôm hùm Zanzibar|Kamba mti wa kuchoma|Tanzania|vi|tomhum,dua,chanh
Tôm hùm bờ Tây Nam Phi|Weskus kreef|Nam Phi|vi|tomhum,bo_sua,la
Bào ngư Cape|Perlemoen|Nam Phi|dia|baongu,bo_sua,toi
Cừu quay nguyên con|Mechoui|Maroc|vi|cuu,muoi,la
Cá tầm nướng biển Caspi|Kabab-e ozunburun|Iran|xien|ca,trungca,chanh`,
}
