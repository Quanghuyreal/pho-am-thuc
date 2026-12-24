import type { SnackKind } from './dishes.ts'

export const SNACK_DATA: Record<SnackKind, string> = {
  che: `
Chè đậu xanh|Chè đậu xanh|Việt Nam|ly|dau,dua
Chè đậu đen|Chè đậu đen|Việt Nam|ly|dauden,da
Chè ba màu|Chè ba màu|Việt Nam|ly|dau,dauden,dua
Chè bưởi|Chè bưởi|Việt Nam|to|buoi,dau
Chè chuối|Chè chuối|Việt Nam|to|chuoi,dua
Chè khúc bạch|Chè khúc bạch|Việt Nam|to|sua,vai
Chè hạt sen long nhãn|Chè hạt sen long nhãn|Việt Nam|to|sen,nhan
Chè trôi nước|Chè trôi nước|Việt Nam|to|nep,gung
Chè Thái|Chè Thái|Việt Nam|ly|mit,dua,vai
Chè bắp|Chè bắp|Việt Nam|to|bap,dua
Tàu hũ nước đường|Tàu hũ nước đường|Việt Nam|to|dauhu,gung
Sâm bổ lượng|Sâm bổ lượng|Việt Nam|ly|sen,rongbien,da`,
  traSua: `
Trà sữa trân châu|Trà sữa trân châu|Đài Loan|ly|tra,sua,tranchau
Trà sữa đường đen|Trà sữa đường đen|Đài Loan|ly|sua,tranchau,sot
Trà sữa khoai môn|Trà sữa khoai môn|Đài Loan|ly|khoaimon,sua
Trà sữa matcha|Trà sữa matcha|Đài Loan|ly|matcha,sua
Trà sữa ô long|Trà sữa ô long|Đài Loan|ly|tra,sua
Trà sữa Thái|Cha yen|Thái Lan|ly|tra,sua,da
Trà đào cam sả|Trà đào cam sả|Việt Nam|ly|tra,dao,cam
Trà vải|Trà vải|Việt Nam|ly|tra,vai
Trà chanh dây|Trà chanh dây|Đài Loan|ly|tra,chanh
Trà ô long kem phô mai|Trà ô long kem phô mai|Đài Loan|ly|tra,phomai
Sữa tươi thạch dừa|Sữa tươi thạch dừa|Đài Loan|ly|sua,dua
Hồng trà mật ong|Hồng trà mật ong|Đài Loan|ly|tra,matong`,
  caPhe: `
Cà phê đen đá|Cà phê đen đá|Việt Nam|ly|caphe,da
Cà phê sữa đá|Cà phê sữa đá|Việt Nam|ly|caphe,sua,da
Bạc xỉu|Bạc xỉu|Việt Nam|ly|sua,caphe
Cà phê trứng|Cà phê trứng|Việt Nam|tach|caphe,trung
Cà phê muối|Cà phê muối|Việt Nam|tach|caphe,kem
Cà phê cốt dừa|Cà phê cốt dừa|Việt Nam|ly|caphe,dua
Espresso|Espresso|Ý|tach|caphe
Cappuccino|Cappuccino|Ý|tach|caphe,sua
Latte|Caffè latte|Ý|tach|sua,caphe,kem
Mocha|Mocha|Hoa Kỳ|tach|caphe,socola
Ca cao nóng|Hot chocolate|Mexico|tach|socola,sua
Cold brew cam|Cold brew cam|Hoa Kỳ|ly|caphe,cam`,
  banhNgot: `
Bánh su kem|Choux à la crème|Pháp|banh|bot,kem
Bánh flan|Crème caramel|Pháp|dia|trung,sot
Bánh bông lan|Bánh bông lan|Việt Nam|banh|bot,trung
Bánh sừng bò|Croissant|Pháp|banh|bot,bo_sua
Bánh tart trứng|Pastel de nata|Bồ Đào Nha|banh|trung,bot
Bánh quy sô cô la|Chocolate chip cookie|Hoa Kỳ|dia|bot,socola
Bánh cuộn dâu|Swiss roll|Thụy Sĩ|cuon|dautay,kem
Bánh phô mai|Cheesecake|Hoa Kỳ|banh|phomai,dautay
Tiramisu|Tiramisu|Ý|khay|caphe,kem,socola
Macaron|Macaron|Pháp|khay|hanhnhan,dautay
Bánh rừng đen|Schwarzwälder Kirschtorte|Đức|banh|socola,cherry
Bánh mochi|Mochi|Nhật Bản|khay|nep,dau`,
  kem: `
Kem ốc quế vani|Vanilla cone|Ý|oc|kem,bot
Kem sô cô la|Chocolate gelato|Ý|oc|kem,socola
Kem dâu|Strawberry gelato|Ý|oc|kem,dautay
Kem dừa|Kem dừa|Việt Nam|to|kem,dua
Kem xôi|Kem xôi|Việt Nam|to|kem,nep
Kem bơ|Kem bơ|Việt Nam|ly|kem,bo_trai
Kem chuối|Kem chuối|Việt Nam|xien|chuoi,kem
Kem matcha|Matcha ice cream|Nhật Bản|oc|kem,matcha
Đá bào Hàn Quốc|Bingsu|Hàn Quốc|to|da,dau,sua
Kem xoài|Mango ice cream|Thái Lan|ly|kem,xoai
Banana split|Banana split|Hoa Kỳ|dia|kem,chuoi,cherry
Kem hạt dẻ cười|Pistachio gelato|Ý|oc|kem,hatde`,
}
