# Phố Ẩm Thực

Game web quản lý chuỗi nhà hàng có cạnh tranh đất đai. Bạn là ông bà chủ: chọn hướng ẩm thực, học món, thuê và rèn người, bày trí quán, lên Sao Bếp Vàng, mua đất, đấu giá và thâu tóm. Nhân viên tự làm mọi việc trong quán, bạn không bao giờ phải bấm để nấu hay bưng bê. Hình 3D chạy thẳng trong trình duyệt web, hợp nhất với máy tính.

![Quán ăn buổi sáng](docs/anh/3d-quan-sang.jpg)

![Thành phố nhìn từ trên](docs/anh/3d-thanh-pho.jpg)

![Thành phố ban đêm](docs/anh/3d-thanh-pho-dem.jpg)

## Chạy game

Cần [Node.js](https://nodejs.org) 22.18 trở lên.

```
npm start
```

Lần đầu, lệnh này tự cài thư viện và đóng gói giao diện, sau đó mở máy chủ ở <http://localhost:3000>.

- Trên Windows có thể bấm đúp `choi-game.bat`, trình duyệt sẽ tự mở.
- Nếu PowerShell báo không cho chạy `npm.ps1`, dùng `npm.cmd start`.
- Đổi cổng bằng biến môi trường `PORT`, ví dụ trong PowerShell: `$env:PORT=3001; npm.cmd start`.
- Trình duyệt cần bật WebGL 2 (Chrome, Edge, Firefox, Safari bản mới đều có). Không mở được thì game báo rõ cách bật.
- Máy yếu: vào **Cài đặt → Đồ họa** chọn **Thấp**. Để **Tự động** thì game tự hạ mức khi thấy giật.
- Tắt bằng `Ctrl + C`. Ván chơi lưu trong thư mục `data/saves`.

## Bản web, mở bằng đường link

**<https://quanghuyreal.github.io/pho-am-thuc/>**

Chơi với máy ngay trong trình duyệt, không cần cài Node.js hay mở máy chủ, không cần đăng nhập. Bản này đăng bằng GitHub Pages. Bản web chưa có phần chơi với bạn vì phần đó cần máy chủ.

- **Ván lưu ở đâu:** trong chính trình duyệt đang dùng (IndexedDB), không gửi đi đâu. Mỗi trình duyệt, mỗi máy có danh sách ván riêng, và riêng với bản chạy bằng `npm start`.
- **Lưu lúc nào:** mỗi ngày trong game, mỗi 10 giây khi ván đang chạy, chừng 1 giây sau mỗi lần mua bán, và khi thoát ván hoặc chuyển sang thẻ khác.
- **Khi nào có thể mất:** xóa dữ liệu duyệt web, dùng cửa sổ ẩn danh, đổi trình duyệt hoặc đổi máy, máy gần hết ổ đĩa. Safari xóa dữ liệu của trang sau 7 ngày dùng máy mà không mở lại game; phần này chưa thử được trên máy thật. Ván dài nên chơi bằng Chrome hoặc Edge trên máy tính.
- Trình duyệt chặn lưu thì vẫn chơi được, game hiện dòng báo ở đầu màn hình.
- Một ván chỉ mở được ở một thẻ, để hai thẻ không ghi đè nhau.
- **Cập nhật link khi game có bản mới:** chạy `npm run deploy:web`. Lệnh này dựng bản web rồi đăng lên nhánh `gh-pages`, chừng một, hai phút sau link có bản mới. Các ván đã lưu giữ nguyên. Ai đang mở trang thì tải lại để nhận bản mới.

## Chơi với bạn bè

1. Một người chạy `npm start`. Cửa sổ lệnh in ra hai địa chỉ: một cho máy đó, một cho **bạn bè cùng mạng Wi-Fi**, dạng `http://192.168.x.x:3000`.
2. Chủ phòng cũng nên mở bằng địa chỉ Wi-Fi đó, vào **Chơi với bạn → Tạo phòng**, rồi bấm **Chép đường dẫn mời** để gửi. Bạn bè mở đường dẫn là mã phòng đã điền sẵn. Hoặc gửi mã 6 ký tự để họ tự nhập.
3. Chỗ trống có thể thêm máy, chọn mức Dễ, Vừa hay Khó. Chủ phòng chọn thời lượng rồi bấm **Bắt đầu**.

Lần đầu, Windows có thể hỏi về tường lửa. Hãy cho phép Node.js trên **mạng riêng (Private)**, nếu không bạn bè sẽ không vào được.

Chơi qua Internet thì chưa làm sẵn. Các lựa chọn (tra giá ngày 25-12-2026, nên xem lại trước khi đăng ký):

| Cách | Chi phí | Điểm cần biết |
|---|---|---|
| Đường hầm tạm của Cloudflare (Quick Tunnel) từ máy của bạn | 0 đồng, không cần tài khoản | Máy bạn phải bật suốt ván. Địa chỉ đổi mỗi lần chạy, Cloudflare ghi rõ chỉ dành cho thử nghiệm |
| Render, gói miễn phí | 0 đồng | Ngủ sau 15 phút không ai chơi, mở lại mất chừng 1 phút và **mất ván đã lưu** vì ổ đĩa bị xóa. Cần sửa chỗ lưu ván trước |
| Máy chủ ảo thuê tháng, ví dụ Hetzner | Từ 5,99 euro mỗi tháng chưa thuế ở châu Âu; Singapore chưa tra được giá chắc chắn | Chạy liên tục, giữ được ván. Phải tự cài và trông coi |

Game chưa có tài khoản hay mật khẩu, ai có mã phòng khi ván chưa bắt đầu đều vào được.

Mất mạng giữa chừng: máy quản lý quán thay bạn. Mở lại trang, vào **Chơi tiếp** là nhận lại quán. Chỗ ngồi gắn với trình duyệt, nên hãy dùng đúng trình duyệt cũ.

## Cách chơi

Một ngày dài 3 phút: 2 phút mở cửa, 1 phút đóng cửa.

- **Mở cửa:** khách tự vào, nhân viên tự phục vụ. Bạn theo dõi, tuyển người, đổi giá, lên kế hoạch xây dựng.
- **Đóng cửa:** xem lãi lỗ và điểm nghẽn, mua đất, đấu giá, xây dựng, đào tạo.

Mẹo cho người mới:

- Bấm **Chơi ngay** là vào ván với thiết lập mặc định. Khách đầu tiên trả tiền sau chừng 15 giây ở tốc độ x1.
- Thẻ **Mục tiêu tiếp theo** ở góc trên bên trái luôn ghi một việc nên làm. Bấm vào thẻ là mở đúng màn hình.
- Quán bắt đầu có 500 xu, một đầu bếp và một phục vụ. Nên thuê thêm người dọn bàn trước. Ba ngày đầu, hoặc tới khi quán đạt cấp 3, chưa phải trả lương.
- Bàn bán theo bộ, có sẵn ghế. Bộ từ 4 chỗ mới đón được khách gia đình.
- Đọc phần **Điểm nghẽn** trong Báo cáo và sửa đúng chỗ đó trước.
- Vay ngân hàng để mở quán thứ hai là hợp lý nếu trả được sớm.
- Trước khi mua đất, mở Bản đồ và bấm các lớp Mật độ, Thu nhập, Giá đất, Cạnh tranh. Bấm vào một lô để xem khoảng lãi ước tính.
- Kéo để xoay, lăn chuột hoặc chụm hai ngón để phóng to. Đã phóng to thì kéo để dời khung nhìn, xoay bằng chuột phải hoặc hai nút xoay ở góc màn hình.

### Tính năng mở dần

Mỗi phần mở ra khi nhà hàng đầu tiên lên cấp, kèm một thẻ giới thiệu ngắn bỏ qua được. Phần chưa mở vẫn hiện mờ và ghi cấp cần đạt.

| Cấp | Mở phần |
|---|---|
| 2 | Cửa hàng và sắp xếp quán |
| 3 | Bản đồ và mua đất |
| 4 | Nâng sao, đập thẻ |
| 5 | Mở thêm quán, quán món phụ, ngân hàng, nhân viên tiếp thị |
| 6 | Đấu giá khu đặc biệt, mua lại quán của nhà đầu tư nhỏ |
| 8 | Thâu tóm |

Ván ngắn thì các mốc thấp hơn: ở ván 1 giờ là 2, 3, 3, 4, 5, 6. Ai quen rồi thì chọn **Mở hết tính năng từ đầu** lúc tạo ván, áp dụng cho cả phòng.

### Đối thủ chính và nhà đầu tư nhỏ

- **Đối thủ chính:** 2 đến 6 chỗ, người hoặc máy, mặc định 4. Chỉ họ tranh ngôi đầu.
- **Nhà đầu tư nhỏ:** 0 đến 8 người, mặc định 6, luôn do máy chơi. Cùng số vốn và cùng luật, nhưng tối đa 3 quán, không thâu tóm và không vào khu đặc biệt. Tổng cả hai loại không quá 12.
- Có đất kề bên thì hỏi mua lại được quán của họ, giữ nguyên cấp, đồ đạc và nhân viên. Quán đang lãi đòi 130 đến 180% giá trị, quán khó khăn đòi 90%. Nhiều người cùng muốn thì đấu giá. Mỗi người mua lại tối đa một quán trong 5 ngày.

### Bàn ghế, bếp và ba kiểu xếp

![Bốn cấp bàn ghế và bếp](docs/anh/bon-cap-ban-bep.jpg)

- **Mua theo bộ:** bộ 2, 4 hoặc 6 chỗ, đã đủ ghế.
- **Nâng cấp tại chỗ:** bộ bàn ghế có bốn cấp gỗ, mây, nệm, nhung, mở khi quán đạt cấp 1, 4, 9, 15. Bếp cũng có bốn cấp. Nâng chỉ trả phần chênh lệch, đồ giữ nguyên chỗ. Có nút nâng từng món và nút **Nâng tất cả** ghi sẵn tổng tiền.
- **Ba kiểu xếp**, chọn ở **Sắp xếp quán**. Trước khi áp dụng, game ghi số bàn, chỗ ngồi, độ thoáng và lãi ước tính của từng kiểu.

![Xếp dày, Cân bằng, Thoáng đẹp](docs/anh/ba-kieu-xep.jpg)

| Kiểu | Số bàn tối đa | Khách |
|---|---|---|
| Xếp dày | thêm 20% | Kém hài lòng hơn một chút, khách gia đình và sành ăn chi ít hơn |
| Cân bằng | như thường | |
| Thoáng đẹp | bớt 20% | Hài lòng hơn, khách sành ăn chi nhiều hơn hẳn |

Xếp dày hợp khu đông khách túi tiền vừa phải, Thoáng đẹp hợp khu nhà giàu.

### Diện tích lô đất, xây tầng và độ đẹp của quán

Mỗi lô đất có một cỡ, xem ở bảng thông tin lô, ở sàn đấu giá hoặc bật **Bản đồ → Lớp dữ liệu → Diện tích**.

| Cỡ lô | Phòng ăn rộng nhất | Số tầng nhiều nhất | Tổng số bàn kiểu Cân bằng |
|---|---|---|---|
| Nhỏ | 12x12 | 4 | 36 |
| Vừa | 14x14 | 3 | 42 |
| Lớn | 16x16 | 2 | 40 |

Ba cỡ cuối cùng rộng gần như nhau nên giá đất không tính theo cỡ. Lô lớn có chỗ sớm, lô nhỏ phải xây dần lên cao. Lô khởi đầu của ai cũng cỡ vừa. Cỡ lô không giới hạn số Sao Bếp Vàng.

![Quán hai tầng và nhà cao tầng trên bản đồ](docs/anh/quan-nhieu-tang.jpg)

**Xây tầng:** nới phòng hết mức của lô rồi mới xây tầng, làm lúc đóng cửa như mở rộng phòng.

- Mỗi tầng thêm số bàn và đồ trang trí như tầng 1, thêm một bếp và thêm chỗ cho nhân viên. Mỗi tầng có kiểu xếp riêng.
- Bếp, quầy, tủ lạnh ở tầng 1. Cầu thang chiếm hai ô ở mỗi tầng và không được chắn.
- Tầng sau đắt hơn tầng trước, phí mỗi ngày cũng cao hơn. Phục vụ trên lầu chậm hơn nên cần thêm người.
- Trước khi xây, game cho biết bàn kín bao nhiêu phần thời gian, khách bỏ về vì hết bàn, vốn và lời thêm ước tính. Quán còn vắng thì có cảnh báo.
- Trong quán, bấm nút **Tầng 1, Tầng 2...** để xem từng tầng. Trên bản đồ, nhà cao đúng số tầng đã xây.

Đồ trang trí, kiểu sàn, kiểu tường và bàn ghế cấp cao cho quán **điểm đẹp**. Phòng càng rộng càng cần nhiều điểm. Đủ điểm thì khách trả thêm 8% và hài lòng hơn, chưa đủ thì được theo tỉ lệ. Trước khi mua, cửa hàng ghi sẵn món đó giúp lời thêm khoảng bao nhiêu xu mỗi ngày. Bày nhiều món giống nhau thì món sau đẹp thêm ít dần, nên mua đa dạng sẽ lợi hơn.

### Nhân viên tiếp thị

Mở ở cấp 5. Có bậc, sao, cấp, skill và đập thẻ như mọi nghề khác, nhưng làm cho cả chuỗi nên không chiếm chỗ của quán nào. Mỗi 4 quán được một người, ít nhất một. Chợ việc ngày nào cũng có vài người.

Mỗi người lo một chương trình một lúc. Bạn chọn quán và ngày bắt đầu, hẹn trước từ 1 đến 5 ngày. Chưa tới ngày thì hủy được và nhận lại đủ phí.

| Chương trình | Tác dụng | Kéo dài | Phí |
|---|---|---|---|
| **Đón nhà phê bình** | Bắt buộc có để mời. Ngày chấm cả quán làm nhanh hơn 8 đến 15%, khách hài lòng thêm 3 đến 6%. Hôm sau nhân viên hơi mệt | 1 ngày | 600 xu |
| **Quảng bá** | Khách được mời gọi thêm món, mỗi hóa đơn cao hơn 8 đến 16%. Quán còn bàn trống thì khách tới cũng đông hơn 20 đến 40% | 2 ngày | 160 xu |
| **Chăm danh tiếng** | Danh tiếng của quán tăng nhanh gấp 2 đến 3,4 lần | 3 ngày | không |

Tay nghề càng cao thì tác dụng càng mạnh. Trước khi chọn ngày chấm, game cho xem số nhóm và độ hài lòng mấy ngày gần nhất, khả năng đạt và còn thiếu gì. Với Quảng bá, game ghi sẵn lời thêm khoảng bao nhiêu xu sau khi trừ phí.

### Giao việc cho quản lý

Quán có quản lý thì tích **Giao cho quản lý tự tuyển người** ở bảng Nhà hàng. Mỗi tối quản lý làm các việc sau.

- **Tìm chỗ nghẽn:** xem khách bỏ về vì chờ món, chờ ghi món, bàn chưa dọn hay chờ tính tiền, và nghề nào đang quá tải. Hết bàn hoặc thiếu bếp thì báo cho bạn chứ không tuyển thêm người.
- **Chọn người:** so khách giữ lại được với tiền lương, có tính skill hợp thực đơn. Không lợi hơn tiền lương thì không tuyển.
- **Giữ quỹ:** luôn để dành đủ 3 ngày lương của cả chuỗi.
- **Gợi ý đổi người** khi chợ có người hơn hẳn. Bạn bấm **Đổi người** mới đổi, và người cũ chỉ nghỉ khi người mới đã nhận lời. Không bao giờ gợi ý thay người bạn đã bỏ tiền nâng cấp hoặc đào tạo.
- **Ghi sổ:** mỗi lần tuyển hoặc không tuyển được đều có một dòng lý do ở **Sổ của quản lý**.

Quản lý bậc càng cao thì chấm người càng chuẩn.

### Bà con ủng hộ

Trợ lực nhẹ cho người bị bỏ xa, chỉ có ở ván dài hơn 3 giờ và không có ở ván Vô tận.

- **Ai được:** đối thủ chính đứng cuối và có tài sản dưới 70% trung bình các đối thủ chính còn lại. Mỗi lúc tối đa một người, người và máy theo cùng luật.
- **Được gì:** mọi quán thu hút khách hơn 15%, mọi khoản vay ngân hàng cũ và mới không tính lãi. Giá mở quán giữ nguyên.
- **Vay ưu đãi:** thêm một khoản vay riêng không cần thế chấp, tổng nợ tối đa bằng 15% tài sản và ít nhất bằng giá gốc một nhà hàng. Hạn mức tính lại mỗi lần xét. Hạn mức vay thường không đổi.
- **Khi nào:** xét lần đầu lúc đi được 15% ván, rồi cứ 5% ván xét lại một lần. Kết thúc khi không còn đứng cuối hoặc tài sản đạt 80%. Sau đó khoản vay về lãi thường, không tính bù; phần vay ưu đãi còn nợ tính lãi theo biểu có thế chấp và không bị đòi gốc ngay.
- **Ai biết:** chỉ người được giúp thấy thông báo và nhãn ở góc trên bên trái, bấm vào để xem giải thích.

### Các phần khác

| Việc | Cách làm |
|---|---|
| **Cấp nhà đầu tư** | Một thang 30 cấp cho mỗi ván, gộp luôn thành tựu. Mỗi cấp tặng 2 kim cương, cấp chia hết cho 5 tặng 5. Có danh hiệu và khung tên. |
| **Kim cương** | Chỉ mua đồ làm đẹp: đồng phục, biển hiệu, mặt tiền, hiệu ứng đập thẻ, khung tên, vài món trang trí. Bấm **Ngắm thử** để xem trước khi mua. Không đổi ra xu, không nạp tiền. |
| **Khách quen** | 24 người, ai cũng có món ruột. Phục vụ tốt 2 và 5 lần thì họ kể chuyện, đủ 9 lần thì tặng món kỷ niệm để bày trong quán. Khách thân rủ thêm bạn và boa 8%. Xem ở **Hồ sơ → Khách quen**. |
| **Món ăn** | 4 hướng: châu Á, châu Âu, châu Mỹ, Trung Đông và châu Phi. Mỗi hướng 100 món (40 bình dân, 35 trung lưu, 25 sang trọng), học dần bằng xu. Thêm 4 món cơ bản có sẵn và 60 món của 5 loại quán phụ. |
| **Cấp quán** | Tăng khi phục vụ khách, tối đa 20. Số món bán cùng lúc tăng từ 4 đến 20. Món trung lưu mở ở cấp 8. |
| **Được công nhận** | Cấp 15, danh tiếng từ 4,0 và có **nhân viên tiếp thị** thì mời được nhà phê bình đến chấm một ngày. Ngày đó phục vụ từ 8 nhóm và hài lòng từ 70% là đạt, mở món sang trọng. |
| **Sao Bếp Vàng** | Đã công nhận, cấp 20 và đủ xu, lô cỡ nào cũng lên được 10 sao. Mỗi sao cho 5 kim cương, thêm 1 xu mỗi suất bán ra, đông khách hơn và không bị thâu tóm. |
| **Nhân viên** | 7 bậc C, B, A, S, SS, SSS, SSS+; mỗi bậc 5 sao; 10 cấp. Đủ 5 sao thì đập thẻ để lên bậc. |
| **Cửa hàng** | Bộ bàn ghế, bếp, đồ trang trí sàn và tường, kiểu lát sàn, kiểu tường. Bấm **Sắp xếp** để kéo thả, xoay, cất kho hoặc chọn một trong ba kiểu xếp. |
| **Khu đặc biệt** | Trung tâm, hành chính, nhà giàu chỉ bán qua đấu giá 4 ngày một phiên. Muốn xây cần quán đầu tiên cấp 15, cấp 10, hoặc được công nhận. |
| **Sáu khu** | Mỗi khu có mật độ khách, thu nhập và giờ cao điểm riêng, từng lô lại khác nhau. Món và giá phải hợp túi tiền của khu. |
| **Tin quy hoạch** | Trường học, trung tâm thương mại, công viên, giải tỏa... được báo trước 3 đến 5 ngày kèm khả năng thành. Làm xong thì khách và giá đất quanh đó đổi theo. |
| **Khách đi nhiều quán** | Khách ăn xong còn đói và còn tiền thì đi tiếp, tối đa 3 quán, không quay lại quán cũ. Báo cáo cho biết khách đến từ đâu, đi sang đâu, bao nhiêu phần trăm ở lại trong chuỗi của bạn. |
| **Ngân hàng** | Thế chấp đất để vay. Khoản càng lớn lãi càng thấp: 15%, 12%, 9%, 7% mỗi tháng (10 ngày). Vay không thế chấp lãi 18%. Gộp khoản tốn phí 2%. Thiếu lãi quá 2 ngày thì ngân hàng bán đấu giá đất từ 70% giá trị, trừ nợ xong còn dư thì trả lại bạn. |
| **Bảng bên** | Trên máy tính, bảng mở ra chiếm nửa màn hình và chia hai cột để thấy hết một lượt. Dài hơn một màn hình thì lật trang bằng nút ‹ › hoặc lăn chuột, không phải kéo xuống. Trong Nhân sự, mỗi người một hàng, bấm vào để mở thẻ. |
| **Giá món** | Trong Thực đơn, mỗi món có thanh ngang để kéo giá từ 50% đến 200% giá gợi ý. Vạch xanh là giá gợi ý. |
| **Nhiều quán** | Nhà hàng → **Mọi quán**: lọc quán có vấn đề, chọn nhiều quán rồi đổi giá, thực đơn, người quản lý một lần. |

Tỉ lệ đập thẻ (thất bại chỉ mất xu, lần sau tỉ lệ cao hơn):

| Lên bậc | B | A | S | SS | SSS | SSS+ |
|---|---|---|---|---|---|---|
| Tỉ lệ lần đầu | 80% | 60% | 40% | 25% | 15% | 8% |
| Cộng thêm mỗi lần thất bại | 10% | 10% | 8% | 6% | 5% | 4% |

### Thời lượng

| Chọn | Số ngày |
|---|---|
| 1 giờ | 20 |
| 2 giờ | 40 |
| 3 giờ (mặc định) | 60 |
| 5 giờ | 100 |
| 10 giờ | 200 |
| Tùy chỉnh 1 đến 20 giờ | 20 đến 400 |
| Vô tận (chỉ khi chơi với máy) | không giới hạn |

Thời gian tính ở tốc độ x1. Ván tự lưu sau mỗi ngày và khi thoát. Chơi với máy thì tạm dừng và x2, x4 tùy ý; chơi online thì mọi người phải đồng ý.

## Những điểm tự quyết định

Bản mô tả để ngỏ các điểm sau, và đây là cách game đang làm.

**Quán, món ăn và danh hiệu**
- Danh tiếng, thực đơn, cấp và sao tính riêng cho từng quán. Danh tiếng của cả chuỗi là trung bình theo số khách. Quán mới hưởng một nửa phần danh tiếng vượt trên 2,5.
- Giá từng món đặt chung cho cả chuỗi, mỗi quán có thêm một mức giá riêng.
- Nhà phê bình tốn 600 xu (nhân theo độ dài ván), hẹn trước ít nhất một ngày và báo kết quả lúc đóng cửa kèm lý do nếu trượt. Trượt thì 3 ngày sau mới mời lại được.
- Cấp cao và nhiều sao thì đông khách hơn. Tiền lên sao được giữ nguyên trong tổng tài sản.
- Quán phụ bán 12 món riêng, có nhóm khách ăn vặt riêng, không có công nhận và Sao Bếp Vàng.
- Quán cùng loại ở gần nhau chia khách. Càng nhiều quán thì mở quán mới càng đắt và phí điều hành chuỗi càng cao.

**Cửa hàng và sắp xếp**
- Mua đồ, học món, lên sao nhân viên và đập thẻ có hiệu lực ngay. Mua đất, xây, mở rộng phòng, đào tạo đặt lúc mở cửa thì thành kế hoạch, tự làm khi đóng cửa.
- Đồ mới mua tự vào chỗ trống, hết chỗ thì vào kho. Mỗi cỡ phòng có giới hạn số bàn, bếp và đồ trang trí.
- Độ thoáng tính từ khoảng trống thật quanh từng bàn và số bàn trong phòng, không tính theo tên kiểu xếp. Tự kéo tay cũng được tính như vậy. Phòng rộng mà mới có vài bàn thì chưa được thưởng.
- Tự bày tay thì được đặt tới số bàn của kiểu Xếp dày. Đổi sang kiểu ít bàn hơn thì bàn dư cất vào kho, không mất.
- Tự xếp đặt bếp và tủ lạnh thành cụm sát tường trong, quầy gần cửa, chừa lối thẳng từ cửa tới bếp. Bàn cùng cỡ đứng cạnh nhau, bàn lớn ở phía trong. Cây đặt ở góc và hai bên cửa, đồ treo tường cách đều.
- Quãng đường nhân viên đi không phụ thuộc cách bày. Chỉ lưu được khi có bếp, bàn, quầy, tủ lạnh và mọi thứ đều có lối đi.
- Đồ trang trí mua bằng xu tính vào vốn của quán và đắt dần theo độ dài ván như bàn ghế. Mỗi bộ bàn ghế cấp 1, 2, 3, 4 cho 0, 1, 2, 3 điểm đẹp, cả quán góp nhiều nhất 60%, phần còn lại phải nhờ trang trí.
- Đủ điểm đẹp ở mọi cỡ phòng mà không cần kim cương. Món trang trí bằng kim cương chỉ đẹp ngang một món xu hạng vừa, mua vì thích.
- Trang trí và độ thoáng cộng lại làm khách hài lòng thêm nhiều nhất 0,12 (thang 0 đến 1).
- Bán lại đồ được 50% xu. Đồ mua bằng kim cương thì bỏ đi không được hoàn.
- Kim cương chỉ kiếm được trong ván, không đổi thành xu và không tính vào tài sản.
- Mặt tiền chỉ thấy trên bản đồ, nên khi ngắm thử mặt tiền thì game tự mở bản đồ.

**Diện tích lô và tầng**
- Những lô đối xứng nhau trên bản đồ mà cùng khu thì cùng cỡ, để không ai được chỗ ngồi tốt hơn.
- Quán món phụ không mở rộng phòng, không xây tầng nên cỡ lô nào cũng như nhau.
- Thêm tầng không làm quán hút khách hơn, chỉ thêm chỗ ngồi. Đã thử cho mỗi tầng tăng sức hút nhưng không cần: quán đông thì tầng nào cũng hoàn vốn.
- Khách được xếp vào bàn vừa cỡ ở tầng thấp trước. Tiền xây tầng tính vào giá trị quán khi vay, bán, đấu giá và thâu tóm.
- Lời thêm khi xây tầng được ghi bằng 75% số tính ra, vì đo thực tế thường thấp hơn.
- Vừa xây hoặc vừa mở bản lưu cũ thì phải hết một ngày mở cửa mới có số đo bàn kín.
- Mở ván lưu từ bản trước: lô đang có chủ được coi là lô vừa, mọi quán là một tầng, giữ nguyên đồ đạc và sao. Quán đã rộng hơn mức của lô vừa thì lô được tính là lớn và theo số tầng của lô lớn.

**Người mới bắt đầu**
- Chợ việc ba ngày đầu có nhiều người dọn bàn và thu ngân hơn, vì quán nào cũng cần hai nghề này trước.
- Học món mới khi thực đơn đã đầy thì món mới thay món cơ bản kém lời nhất. Món đã bỏ tiền học thì không bị gỡ.
- Mỗi lúc chỉ có một mục tiêu, chọn theo tình trạng thật của quán (thiếu người, hết bàn, sắp mở phần mới...). Thưởng tối đa 4 lần mỗi ngày. Đầu ngày, mục tiêu không còn hợp thì được đổi. Máy cũng nhận thưởng theo cùng luật.
- Trước ngày bắt đầu trả lương, game nhắc trước một ngày.

**Đối thủ và nhà đầu tư nhỏ**
- Chỗ khởi đầu của đối thủ chính được bốc thăm mỗi ván. Các chỗ này đã được đo để ngang sức nhau.
- Nhiều máy cùng tới lượt thì bốc thăm thứ tự, để không máy nào luôn được thấy giá của máy khác rồi mới trả.
- Nhà đầu tư nhỏ mở quán đầu tiên ở ngoại ô, cách nhà đối thủ chính ít nhất 5 lô khi còn chỗ. Hết chỗ thì mới vào khu phố.
- Tất cả nhà đầu tư nhỏ dùng chung một màu xám nâu kèm tên. Sáu đối thủ chính có sáu màu và sáu biểu tượng riêng.
- Tin của người khác được gom vào **Tin trong phố**. Chỉ chuyện liên quan tới bạn mới hiện thành thông báo.
- Mỗi chủ đất nhận tối đa một đề nghị thâu tóm trong 3 ngày. Vừa trả phí giữ đất trong 10 ngày thì lần sau chỉ trả một nửa.
- Thắng nhờ đất cần 50% số lô khi có 2 đến 4 đối thủ chính, 40% khi có 5, 35% khi có 6.

**Bốn ca và thời tiết**
- Quán mở từ 6 đến 22 giờ. Sáng 6 đến 10 giờ, trưa 10 đến 14 giờ, chiều 14 đến 18 giờ, sau đó là tối. Ánh sáng, nhạc nền và lượng khách đổi theo ca. Lượng khách theo giờ cao điểm của từng khu.
- Mưa chỉ có khi sự kiện mưa bão diễn ra. Khách và người đi đường cầm ô, mặt đường ướt.

**Khu vực và khách**
- Thành phố đối xứng bốn phía, góc nào cũng có đủ khu hành chính và khu nhà giàu. Ván lưu cũ giữ nguyên bản đồ cũ. Mật độ và thu nhập của lô đổi dần theo dự án quy hoạch, giá đất nhích theo mỗi ngày chứ không nhảy một lần.
- Dự án giải tỏa chỉ làm khu đó vắng khách một thời gian, không lấy đất hay quán của ai.
- Độ đói, tiền mang theo và số quán đã ghé đi cùng từng nhóm khách. Lượng khách ra đường tự chỉnh để tổng chi tiêu cả thành phố gần bằng lúc mỗi người chỉ ăn một quán.
- Quán mở sau được thừa hưởng 40% số cấp của quán giỏi nhất, để mở quán ở khu mới không phải làm lại từ đầu.

**Ngân hàng**
- Hạn mức gốc trong bản yêu cầu là 60% giá đất, 40% công trình và 300 xu không thế chấp. Với mức đó, máy vay hết hạn mức áp đảo hẳn trong mô phỏng. Hạn mức hiện tại là **15% giá đất, 5% công trình, 100 xu không thế chấp**, còn lãi suất giữ nguyên.
- Các mốc tiền được hưởng lãi thấp tăng theo độ dài ván, giống mọi giá khác.
- Lãi tính theo ngày, trừ một lần cuối tháng. Vay giữa tháng chỉ chịu lãi những ngày còn lại. Ngân hàng nhắc trước 2 ngày.
- Thứ tự ngân hàng bán: lô nhỏ nhất đủ bù trước, lô chưa thế chấp trước lô đã thế chấp, lô khởi đầu sau cùng.
- Nợ vượt 85% giá trị lô thế chấp thì có 5 ngày để trả bớt hoặc đổi tài sản.
- Màu rủi ro: xanh khi tiền lãi dưới 20% lãi của chuỗi và nợ dưới 45% tài sản thế chấp, vàng khi vượt một trong hai, đỏ khi vượt 50% hoặc 70%.
- Đối thủ không thấy bạn nợ bao nhiêu hay lô nào đang thế chấp.

**Hình 3D**
- Khu phố được dựng sẵn khi vào ván, có thanh tiến độ. Nhà cửa suy ra từ số liệu của lô nên ai cũng thấy cùng một thành phố, và nhà cao dần khi khu phát triển.
- Nhà che mất lô đang chọn thì tự mờ. Tường và đồ cao nằm giữa camera và phòng ăn tự ẩn.
- Mọi hình đều dựng bằng mã. Bộ Kenney ở thư mục gốc không được dùng tới.
- Hiệu ứng đập thẻ, lên sao, thắng đấu giá có nút bỏ qua, và tự tắt khi bật **Giảm chuyển động**.

**Đất và xây dựng**
- Nếu không có đối thủ nào kề lô đất thì mua được ngay. Nếu có, chờ 8 giây xem ai cùng muốn; từ hai người trở lên thì đấu giá.
- Người đăng ký trước được tính là đang dẫn đầu ở giá khởi điểm. Tiền đang dẫn đầu bị giữ lại, không tiêu việc khác được.
- Lô ở khu đặc biệt không ai mua thì vẫn thuộc thành phố và có thể lên sàn ở phiên sau.
- Công trình phụ phục vụ quán gần nhất của cùng chủ. Mỗi quán lo được tối đa 2 quầy mang đi. Mỗi người chỉ có một trường đào tạo.

**Thâu tóm và phá sản**
- Bên thâu tóm phải đặt cọc đủ tiền. Phí giữ đất là 30% giá đề nghị và nộp cho thành phố.
- Chủ đất không trả lời trong 30 giây thì coi như bán.
- Quán bị thâu tóm giữ nguyên cấp và đồ đạc, nhân viên về quán khác của chủ cũ. Món mà chủ mới chưa học thì bị bỏ khỏi thực đơn.
- Đất của người phá sản được đấu giá từng lô, khởi điểm 50% giá trị. Lô không ai mua thì thành phố thu hồi và phá công trình.

**Nhân sự**
- Lời mời việc được giữ kín 8 giây, ai trả lương cao nhất thì được, bằng nhau thì xét danh tiếng.
- Chỉ mời được nhân viên đối thủ khi họ đang chán nản. Kết quả chốt lúc đóng cửa, chủ cũ có thể tăng lương để giữ. Người từ bậc S trở lên thì phải bồi thường cho chủ cũ một nửa số xu đã đầu tư.

**Nhân viên tiếp thị**
- Cùng một người hoặc cùng một quán phải nghỉ 2 đến 3 ngày mới chạy lại đúng chương trình đó.
- Khách hài lòng thêm nhờ ngày chấm được tính chung vào mức tối đa 0,12 với trang trí và độ thoáng.
- Người tiếp thị nghỉ việc trước ngày hẹn thì nhà phê bình vẫn tới, chỉ là không có ai giúp.
- Sự kiện ngẫu nhiên có nhà phê bình ghé phố vẫn chấm quán đủ điều kiện, không cần người tiếp thị. Đây là may mắn, không hẹn được.
- Khả năng đạt là ước tính theo 5 ngày gần nhất, ngày càng gần càng được coi trọng.
- Mở ván lưu từ bản trước: quán đã được công nhận và lịch hẹn đã đặt giữ nguyên, lịch đó không cần người tiếp thị.

**Quản lý tuyển người**
- Quản lý xem hai ngày gần nhất. Gỡ được khâu nghẽn thì khách đông lên, nên quản lý tính luôn khâu nào sẽ quá tải tiếp theo.
- Thiếu hẳn đầu bếp hoặc nghề quán đang cần thì tuyển ngay, chỉ cần đủ một ngày lương.
- Lời mời để đổi người không chiếm thêm chỗ của quán. Có người khác trả cao hơn thì người cũ vẫn ở lại.
- Máy từ mức Vừa cũng giao việc cho quản lý và nghe gợi ý đổi người khi đủ tiền, nhưng vẫn tự tuyển thêm. Đã thử giao hẳn: máy giữ ít tiền mặt nên hay vướng quỹ lương 3 ngày, tài sản cuối ván giảm 6%.

**Thời gian và online**
- Ván dài thì mọi khoản đầu tư đắt hơn và lên cấp chậm hơn, để cuối ván vẫn còn việc để làm. Riêng giá Sao Bếp Vàng giữ nguyên, nên 10 sao chỉ hợp với ván từ 10 giờ.
- Trong phòng chờ, mỗi người tự chọn hướng ẩm thực. Máy chọn hướng chưa ai dùng.
- Ván của bản bán bàn ghế rời: mỗi bàn cùng số ghế của nó đổi thành bộ có cấp cao nhất mà giá không vượt giá trị cũ, phần dư trả lại bằng xu.
- Ván lưu từ hai bản liền trước mở được và tự chuyển sang luật mới. Ván cũ hơn thì game báo rõ lý do và giữ nguyên tệp.
- Khi người chơi đang có đấu giá, thâu tóm hoặc đăng ký đất, tốc độ tự về x1 để kịp quyết định.
- Bỏ phiếu chỉ tính người đang kết nối và chưa phá sản, trong 30 giây.
- Hết giờ, chỉ cần một người chọn kết thúc là ván kết thúc. Kết quả ở mốc cũ vẫn được giữ.
- Ván gia hạn giữ nhịp độ cũ. Chế độ Vô tận dùng nhịp của ván 100 ngày.
- Phòng không còn ai kết nối thì ván dừng lại chờ.
- Bảng bên chia hai cột khi cửa sổ rộng từ 1.180 điểm ảnh và cao trên 500. Điện thoại và cửa sổ hẹp giữ một cột kéo xuống, vì chia đôi thì chữ quá nhỏ.
- Khách được mời chi thêm 8 đến 16% chứ không cao hơn. Đã thử 12 đến 24%: một đợt lời 421 đến 506 xu, chuỗi mạnh bỏ xa hơn, người chót thoát đáy chỉ còn 21% (96 ván).
- Kéo thanh giá thì ngừng tay một chút game mới gửi giá mới, để không gửi hàng chục lần.

**Bà con ủng hộ**
- Độ dài ván tính theo lúc tạo, nên ván 3 giờ gia hạn thêm vẫn không có luật này.
- Tiền lãi báo trước là mức cao nhất có thể: những ngày sau lần xét lại kế tiếp được tính theo lãi thường.
- Lãi đã cộng từ trước khi được giúp vẫn phải trả.
- Vay ưu đãi nhiều lần thì cộng chung vào một khoản. Vay thêm không làm lãi của phần cũ tăng.
- Hạn mức giảm ở lần xét sau thì không đòi lại phần đã vay. Gộp với khoản khác thì thành khoản thường, phải đủ tài sản thế chấp.

## Dành cho người phát triển

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy máy chủ và giao diện, tự tải lại khi sửa mã, ở <http://localhost:5173> |
| `npm test` | Toàn bộ kiểm thử |
| `npm run typecheck` | Kiểm tra kiểu |
| `npm run simulate -- 144` | Mô phỏng 144 ván toàn máy. Thêm `kho`, `h=1,3` (giờ), `n=2,4,6` (đối thủ chính), `m=0,6` (nhà đầu tư nhỏ) để lọc; `tl=15,0,15,1` để thử mức Bà con ủng hộ khác (khách +15%, lãi 0%, vay ưu đãi 15% tài sản, tối thiểu 1 nhà hàng), `tl=0` là tắt |
| `node scripts/layouts.ts 12 4 4 20` | Đo lãi của ba kiểu xếp ở sáu khu: 12 ván nền, đo 4 ngày, phòng cỡ 4 (0 đến 4), từ ngày 20. Thêm `ban` để đo bốn cấp bàn ghế, `dep` để đo trang trí |
| `node scripts/storeys.ts 10 20 40` | Lãi và số ngày hoàn vốn của từng tầng theo ba cỡ lô ở quán đông khách, 10 ván, đo từ ngày 20 và ngày 40 |
| `node scripts/decor.ts 10` | Số ngày hoàn vốn đồ trang trí và từng cấp bàn ghế ở các quán đông khách, 10 ván toàn máy |
| `node scripts/marketing.ts 6` | Đo từng chương trình tiếp thị ở các quán của máy, 6 ván, và so khả năng đạt mà game báo với kết quả thật |
| `node scripts/managers.ts 8` | So lãi của quán thiếu người khi quản lý tuyển theo cách cũ, cách mới, và khi chủ quán nghe gợi ý đổi người |
| `node scripts/perf.ts` | Đo tốc độ máy chủ khi thành phố có 100 quán |
| `npm run build` | Đóng gói giao diện vào `dist` |
| `npm run build:web` | Đóng gói bản web chơi với máy vào `web/dist` |
| `npm run deploy:web` | Dựng bản web rồi đăng lên GitHub Pages |

| Thư mục | Nội dung |
|---|---|
| `src/shared/config.ts` | **Mọi con số cân bằng** |
| `src/shared/data/` | Món ăn (mỗi hướng một tệp), đồ trong cửa hàng, skill, thành tựu |
| `src/shared/rules/` | Luật chơi, không dính tới giao diện |
| `src/server/` | Máy chủ: phòng, bỏ phiếu, lưu ván. Giữ toàn bộ trạng thái và kiểm tra mọi lệnh |
| `web/` | Bản web: chạy đúng `Room` và luật ở trên trong một Web Worker, thay phần mạng và phần lưu tệp. Vài câu chữ khác nhau được thay lúc đóng gói, trong `web/vite.config.ts` |
| `src/client/theme.ts` | Màu, phông, khoảng cách dùng chung |
| `src/client/three/` | Hình 3D bằng Three.js: quán ăn, thành phố, món ăn, nhân vật, hiệu ứng |
| `src/client/ui/` | Các bảng HTML |

Máy chơi chỉ nhìn thấy đúng dữ liệu gửi cho người chơi (`viewFor`) và ra lệnh qua cùng một cửa (`applyAction`), nên không thể có tiền thưởng hay thông tin ẩn.

### Độ mượt

Đo ngày 24-12-2026 bằng Edge toàn màn hình 1920x1080, card Intel tích hợp, đồ họa mức Vừa, tốc độ x1. Màn hình của máy đo chạy 60 Hz nên 60 là mức cao nhất đo được. Mỗi dòng đo 8 giây.

| Cảnh | Khung hình/giây | 1% khung chậm nhất | Lệnh vẽ | Tam giác |
|---|---|---|---|---|
| Quán vừa 12x12, 22 khách | 59,4 | 34,7 | 130 | 312 nghìn |
| Quán 16x16, 30 khách, 17 nhân viên | 59,9 | 44,2 | 162 | 552 nghìn |
| Quán 16x16 lúc mưa, 19 khách | 59,4 | 46,3 | 146 | 336 nghìn |
| Bản đồ 92 quán, cả thành phố | 59,7 | 35,0 | 167 | 368 nghìn |
| Bản đồ 122 quán, cả thành phố | 59,3 | 30,8 | 145 | 474 nghìn |
| Bản đồ 122 quán, phóng gần | 58,5 | 28,7 | 194 | 624 nghìn |

Thấp nhất trong các lần đo là 56,2, ở quán 16x16 vắng khách ngay sau khi vào ván.

Quán nhiều tầng đo ngày 25-12-2026, cùng máy, bằng Edge chạy ngầm khung 1896x988, ván ngày 30, đúng lúc mưa bão.

| Cảnh | Khung hình/giây | 1% khung chậm nhất | Lệnh vẽ | Tam giác |
|---|---|---|---|---|
| Quán 16x16, 2 tầng, 44 bàn, đang xem tầng 1 | 55,0 | 29,6 | 217 | 614 nghìn |
| Quán 14x14, 3 tầng, 42 bàn, đang xem tầng 1 | 55,0 | 15,0 | 208 | 533 nghìn |
| Quán 12x12, 4 tầng, 38 bàn, đang xem tầng 1 | 60,0 | 58,8 | 115 | 204 nghìn |
| Các tầng trên của ba quán đó | 59,4 đến 60 | 30,1 đến 58,8 | 60 đến 142 | 114 đến 299 nghìn |
| Bản đồ, phóng gần | 59,4 | 30,1 | 172 | 393 nghìn |

Mỗi lúc chỉ vẽ một tầng, nên xây thêm tầng không làm máy nặng hơn.

Máy chủ (`node scripts/perf.ts`): với 12 nhà đầu tư và 109 quán, tính trọn một ngày mất 2,75 giây, trong khi một ngày ở x4 dài 45 giây. Nhịp chậm nhất là 326 ms, lúc một máy đang tính đầu tư. Mỗi nhịp chỉ cho một đối thủ máy suy nghĩ để không bị khựng.

### Kết quả cân bằng

Các bảng dưới đây đo trước khi có luật Bà con ủng hộ, trừ bảng riêng của luật đó. Luật này chỉ ảnh hưởng tới ván dài hơn 3 giờ.

Mô phỏng 1.186 ván toàn máy, đủ bốn tính cách, đổi chỗ ngồi giữa các ván. Không ván nào lỗi hay treo.

| Tính cách thắng | 1 giờ, Khó | 3 giờ, Khó | 10 giờ, Khó | Dễ | Vừa | Khó |
|---|---|---|---|---|---|---|
| Số ván | 750 | 240 | 20 | 48 | 48 | 48 |
| Số đối thủ chính | 2 đến 6 | 2, 4, 6 | 4 | 4 | 4 | 4 |
| Thích gom đất | 24% | 23% | 35% | 25% | 40% | 23% |
| Chăm chút nhà hàng | 23% | 24% | 20% | 25% | 8% | 23% |
| Săn nhân viên giỏi | 27% | 30% | 10% | 23% | 21% | 17% |
| Hay thâu tóm | 26% | 22% | 35% | 27% | 31% | 38% |

Ba cột cuối là ván 1 giờ và 3 giờ trộn đều. Cột 20 và 48 ván chỉ cho biết chiều hướng: mỗi con số có thể lệch chừng 12 đến 20 điểm phần trăm do may rủi.

| | 1 giờ (750 ván) | 3 giờ (240 ván) | 10 giờ (20 ván) |
|---|---|---|---|
| Chưa ngã ngũ trước nửa thời gian | 100% | 88% | 80% |
| Người dẫn đầu lúc nửa ván thua chung cuộc | 24% | 23% | 10% |
| Người chót lúc nửa ván thắng ngược | 4% | 3% | 0% |
| Người chót lúc nửa ván thoát khỏi hạng chót | 26% | 20% | 0% |
| Thắng mà không mua lại quán nhỏ nào | 100% | 97% | 15% |
| Số vụ thâu tóm mỗi ván | 0 | 17,7 | 141,7 |
| Số người phá sản | 0 | 0 | 0 |
| Bậc nhân viên cao nhất từng thấy | S | S | SS |

"Ngã ngũ" nghĩa là ván đã kết thúc, hoặc người dẫn đầu lúc nửa ván có tài sản gấp đôi người thứ hai rồi thắng thật.

**Vị trí khởi đầu.** Cột "gấp" là vị trí thắng nhiều nhất so với mức trung bình.

| Đối thủ chính | 1 giờ (150 ván mỗi dòng) | 3 giờ (80 ván mỗi dòng) |
|---|---|---|
| 2 | gấp 1,05 | gấp 1,18 |
| 3 | gấp 1,28 | chưa đo |
| 4 | gấp 1,17 | gấp 1,30 |
| 5 | gấp 1,20 | chưa đo |
| 6 | gấp 1,24 | **gấp 1,65** |

**Bà con ủng hộ.** Đo ngày 25-12-2026, toàn máy Khó, 6 nhà đầu tư nhỏ. Mỗi cặp số là không có luật → có luật, chơi trên cùng những ván giống nhau.

| | 5 giờ, 4 đối thủ | 10 giờ, 4 đối thủ | 5 giờ, 2 đối thủ | 5 giờ, 6 đối thủ |
|---|---|---|---|---|
| Số ván mỗi bên | 60 | 40 | 30 | 30 |
| Người chót lúc nửa ván thoát hạng chót | 13% → 35% | 8% → 25% | 10% → 10% | 10% → 30% |
| Người chót lúc nửa ván thắng ngược | 0% → 0% | 0% → 0% | 10% → 10% | 0% → 0% |
| Người dẫn đầu lúc nửa ván vẫn thắng | 93% → 87% | 90% → 88% | 90% → 90% | 87% → 90% |
| Tài sản người chót so với người nhất, cuối ván | 49% → 58% | 37% → 55% | 76% → 82% | 34% → 40% |

Có thể cố tình để tụt hạng cho được giúp không? Đã thử cho một máy ngừng đầu tư từ ngày 5 đến 16, 40 ván: số ván thắng đổi từ 5 lên 9 khi không có luật, từ 8 lên 12 khi có luật. Mức tăng như nhau nên không đến từ luật này.

Đích là thoát hạng chót 20 đến 35% và người dẫn đầu vẫn thắng ít nhất 70%. Ván 2 đối thủ không đặt đích thoát hạng chót, vì ở đó thoát chót chính là thắng ngược. Luật giúp người chót bớt bị bỏ xa chứ không giúp thắng ván.

**Ba kiểu xếp.** Đo ngày 25-12-2026: 12 ván nền, đặt cùng một quán vào từng khu rồi chạy 4 ngày với từng kiểu, đã mua đủ bàn. Số trong bảng là lãi mỗi ngày so với kiểu Cân bằng, kèm sai số chuẩn.

| Khu | Phòng 16x16, ngày 20: Xếp dày | Thoáng đẹp | Phòng 16x16, ngày 42: Xếp dày | Thoáng đẹp | Phòng 12x12: Xếp dày | Thoáng đẹp |
|---|---|---|---|---|---|---|
| Ngoại ô | **+10% ± 5** | −7% ± 5 | **+7% ± 4** | −8% ± 4 | **+11% ± 5** | −12% ± 3 |
| Sinh viên | **+12% ± 4** | −5% ± 4 | **+10% ± 3** | −7% ± 3 | **+8% ± 4** | −11% ± 3 |
| Khu phố | +5% ± 5 | +1% ± 3 | +1% ± 3 | +1% ± 2 | +3% ± 4 | −7% ± 4 |
| Hành chính | +3% ± 3 | −4% ± 3 | **+5% ± 2** | −2% ± 3 | +2% ± 3 | −10% ± 3 |
| Trung tâm | +1% ± 3 | +2% ± 4 | −1% ± 3 | 0% ± 3 | −7% ± 3 | −9% ± 1 |
| Nhà giàu | −3% ± 3 | **+7% ± 4** | −2% ± 2 | **+11% ± 4** | −4% ± 4 | +2% ± 3 |

Không kiểu nào thắng ở mọi khu. Ở khu hành chính, Xếp dày chỉ nhỉnh hơn nhẹ.

**Nâng cấp bàn ghế.** Đo ngày 25-12-2026 bằng `node scripts/decor.ts 8` ở các quán đông khách, nâng cả loạt một cấp. Trước đây cấp 2 đã gần hết mức điểm đẹp nên cấp 3 mất khoảng 77 ngày mới hoàn vốn và cấp 4 không lời thêm. Đã chia lại điểm và giá.

| Nâng | Vốn cả quán | Lời thêm mỗi ngày | Hoàn vốn (một phần tư, giữa, ba phần tư số quán) |
|---|---|---|---|
| Gỗ lên mây | 422 | 34 | 10,2 / 12,8 / 15,2 ngày |
| Mây lên nệm | 458 | 34 | 11,0 / 13,2 / 15,8 ngày |
| Nệm lên nhung | 480 | 34 | 11,8 / 13,8 / 17,1 ngày |

**Xây tầng.** Đo ngày 25-12-2026 bằng `node scripts/storeys.ts 10 20 40`: 22 quán đông khách của máy, mỗi quán thử lần lượt từng cỡ lô và số tầng, đã mua đủ bàn và đủ người. Vốn tính cả bàn ghế.

| Tầng xây thêm | Vốn | Lô nhỏ: lời thêm mỗi ngày | Hoàn vốn | Lô vừa | Hoàn vốn | Lô lớn | Hoàn vốn |
|---|---|---|---|---|---|---|---|
| Tầng 2 | 6.400 đến 16.600 | 1.150 đến 1.960 | 3 đến 6 ngày | 2.030 đến 2.850 | 4 đến 5 ngày | 2.840 đến 4.220 | 4 đến 6 ngày |
| Tầng 3 | 7.700 đến 12.200 | 1.340 đến 1.920 | 4 đến 6 ngày | 1.470 đến 2.540 | 5 đến 8 ngày | không có | |
| Tầng 4 | 9.200 | 840 đến 1.440 | 6 đến 11 ngày | không có | | không có | |

Bàn vẫn có khách 85 đến 90% thời gian sau khi xây kín số tầng. Đó là ở quán đông; quán vắng thì xây thêm là lỗ và game có cảnh báo.

**Đồ trang trí.** 769 quán đông khách trong 10 ván: mua đủ độ đẹp thì hoàn vốn sau 6,8 / 8,1 / 10,1 ngày (một phần tư, giữa, ba phần tư số quán).

**Trước và sau khi có tầng và đồ trang trí tăng lãi.** Ván 3 giờ, 4 đối thủ máy Khó, 6 nhà đầu tư nhỏ.

| | Trước (48 ván) | Sau (96 ván) |
|---|---|---|
| Thích gom đất / Chăm chút / Săn nhân viên / Hay thâu tóm thắng | 19 / 23 / 35 / 23% | 27 / 17 / 35 / 21% |
| Người dẫn đầu lúc nửa ván vẫn thắng | 88% | 77% |
| Người chót lúc nửa ván thoát hạng chót | 29% | 36% |
| Ngày có Sao Bếp Vàng đầu tiên | 40 | 45 |
| Số sao của quán tốt nhất lúc hết ván | 6,0 | 4,7 |
| Số quán mỗi người lúc hết ván | 30,5 | 25,2 |
| Người thích cỡ lô nhỏ / vừa / lớn thắng | chưa có cỡ lô | 25 / 28 / 17% |
| Phá sản | 0 | 0 |

Bỏ điều kiện mở rộng hết phòng không làm sao đến sớm hơn, vì tiền nay dành cho tầng và đồ đẹp.

**Bà con ủng hộ sau khi có tầng.** Đo lại 40 ván 5 giờ, 4 đối thủ: người chót lúc nửa ván thoát hạng chót 25%, người dẫn đầu vẫn thắng 88%. Cả hai còn trong đích.

**Nhân viên tiếp thị.** Đo ngày 25-12-2026 bằng `node scripts/marketing.ts 6`, mỗi quán chạy hai lần, có và không có chương trình.

| Quán đang hài lòng | Số quán | Đạt khi không có người giúp | Người bậc B giúp | Người bậc S giúp | Game báo trước (bậc B) |
|---|---|---|---|---|---|
| Dưới 60% | 422 | 0% | 0% | 0% | 1% |
| 60 đến 65% | 71 | 0% | 3% | 8% | 11% |
| 65 đến 70% | 67 | 0% | 72% | 93% | 60% |
| Từ 70% | 190 | 100% | 100% | 100% | 93 đến 98% |

- **Chăm danh tiếng:** danh tiếng tăng thêm 0,05 đến 0,12 sau 6 ngày. Trong thời gian đó lời chưa thay đổi rõ.
- **Quảng bá:** một đợt 2 ngày lời thêm 312 xu với người bậc B, 380 xu với người bậc S, phí 160 xu (58 quán đang kín bàn, ngày 6, 12 và 30). Lời đến từ hóa đơn cao hơn, còn khách thì không đông thêm vì quán đã kín. Bản đầu chỉ kéo thêm khách nên gần như vô ích.

Ván 3 giờ, 4 đối thủ máy Khó: 96 ván trước, 48 ván sau khi có tiếp thị. Gom đất / chăm chút / săn nhân viên / thâu tóm thắng 27 / 17 / 35 / 21% → 15 / 27 / 33 / 25%. Người dẫn đầu lúc nửa ván vẫn thắng 77% → 67%, thoát hạng chót 36% → 27%. Ngày được công nhận không đổi (27).

**Vị trí khởi đầu sau khi có tầng.** Đo ngày 25-12-2026: ván 3 giờ, bốn máy cùng tính cách và cùng hướng món, nên chỉ vị trí là khác nhau. Số trong bảng là tài sản cuối ván so với trung bình (sai số chuẩn khoảng 2,5%) và tỉ lệ thắng.

| Bản đồ | (5, 1) | (10, 14) | (10, 1) | (5, 14) |
|---|---|---|---|---|
| Trước: khu nhà giàu và khu hành chính mỗi khu hai góc (120 ván) | −7%, thắng 18% | −5%, 18% | **+9%, 40%** | +3%, 23% |
| Nay: góc nào cũng có đủ hai khu (100 ván) | −1%, 19% | −2%, 26% | 0%, 22% | +3%, 33% |

Từ khi có tầng và đồ trang trí, khu nhà giàu lời hơn khu hành chính, nên ai khởi đầu gần đó được lợi từ khoảng ngày 30. Đã thử ba bộ vị trí khác trên bản đồ cũ, bộ nào cũng còn lệch từ 7 đến 14%. Các bảng ở trên đo trên bản đồ cũ.

**Quản lý tuyển người.** Đo ngày 25-12-2026 bằng `node scripts/managers.ts`: bớt người ở quán của máy, mỗi nghề chỉ còn một, rồi cho cùng quán đó chạy 10 ngày với từng cách tuyển. Số trong bảng là lời mỗi ngày ở 5 ngày cuối, chưa trừ lương quản lý.

| Cách tuyển | Ngày 6, 12, 20 (96 quán) | Ngày 32, 46 (48 quán) |
|---|---|---|
| Không tuyển ai | 270 | 443 |
| Cách cũ: đủ số người theo khách hôm qua | 482 | 1.690 |
| Quản lý bậc C | 468 | 1.544 |
| Quản lý bậc B | 474 | 1.604 |
| Quản lý bậc S | 480 | 1.682 |
| Quản lý bậc S, chủ quán nghe gợi ý đổi người | **551** | **1.824** |

Tự tuyển chỉ ngang cách cũ khi quản lý giỏi. Phần lời thêm đến từ gợi ý đổi người.

**Với toàn bộ luật hiện tại, trên bản đồ mới.** Máy Khó, 4 đối thủ.

| | 3 giờ (96 ván) | 5 giờ (48 ván) |
|---|---|---|
| Gom đất / Chăm chút / Săn nhân viên / Thâu tóm thắng | 22 / 31 / 23 / 24% | 19 / 21 / 31 / 29% |
| Người dẫn đầu lúc nửa ván vẫn thắng | 76% | 87% |
| Người chót lúc nửa ván thoát hạng chót | 24% | 25% |
| Thắng theo vị trí (5, 1) / (10, 14) / (10, 1) / (5, 14) | 25 / 21 / 32 / 22% | 29 / 23 / 23 / 25% |
| Phá sản | 0 | 0 |

**Những điểm còn lệch**, để ngỏ vì sửa thì phải đổi luật lớn:

- Ván 3 giờ có 6 đối thủ: vị trí (4, 14) thắng 22 trên 80 ván, vượt mức mong muốn 1,5 lần. Trên bản đồ mới (20 ván) vị trí này thắng 7 ván, hai vị trí ở cạnh bên là (1, 5) và (14, 10) thắng 1 và 2 ván. Ván 1 giờ không thấy lệch như vậy.
- Từ khi Quảng bá có lời, ở ván 3 giờ người chót lúc nửa ván chỉ có 41% tài sản của người dẫn đầu, trước đó là 54%. Tỉ lệ thoát hạng chót vẫn trong đích.
- Ván 10 giờ: người chót lúc nửa ván hầu như không thắng ngược được, và gần như phải mua lại quán nhỏ mới thắng.
- Ván 2 đối thủ dài 10 giờ (32 ván, máy Khó): người dẫn đầu lúc nửa ván luôn thắng, 20 ván kết thúc sớm vì đủ đất. Tính theo mỗi lần góp mặt, "Hay thâu tóm" thắng 64%, "Thích gom đất" 58%, "Săn nhân viên giỏi" 50%, "Chăm chút nhà hàng" 29%.
- Chưa ván nào có người phá sản hay có nhân viên bậc SSS.

Bảng đầy đủ ở [docs/ket-qua-mo-phong.txt](docs/ket-qua-mo-phong.txt).

## Bản quyền

Toàn bộ hình ảnh và âm thanh được tạo bằng mã trong dự án. Phông Baloo 2 và Be Vietnam Pro dùng giấy phép SIL Open Font License. Three.js, Socket.IO và Vite dùng giấy phép MIT.
