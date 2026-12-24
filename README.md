# Phố Ẩm Thực

Game web quản lý chuỗi nhà hàng có cạnh tranh đất đai. Bạn là ông bà chủ: chọn hướng ẩm thực, học món, thuê và rèn người, bày trí quán, lên Sao Bếp Vàng, mua đất, đấu giá và thâu tóm. Nhân viên tự làm mọi việc trong quán, bạn không bao giờ phải bấm để nấu hay bưng bê.

![Quán ăn](docs/anh/quan.jpg)

![Bản đồ cuối ván](docs/anh/ban-do.jpg)

## Chạy game

Cần [Node.js](https://nodejs.org) 22.18 trở lên.

```
npm start
```

Lần đầu, lệnh này tự cài thư viện và đóng gói giao diện, sau đó mở máy chủ ở <http://localhost:3000>.

- Trên Windows có thể bấm đúp `choi-game.bat`, trình duyệt sẽ tự mở.
- Nếu PowerShell báo không cho chạy `npm.ps1`, dùng `npm.cmd start`.
- Đổi cổng bằng biến môi trường `PORT`, ví dụ trong PowerShell: `$env:PORT=3001; npm.cmd start`.
- Tắt bằng `Ctrl + C`. Ván chơi lưu trong thư mục `data/saves`.

## Chơi với bạn bè

1. Một người chạy `npm start`. Cửa sổ lệnh in ra hai địa chỉ: một cho máy đó, một cho **bạn bè cùng mạng Wi-Fi**, dạng `http://192.168.x.x:3000`.
2. Chủ phòng cũng nên mở bằng địa chỉ Wi-Fi đó, vào **Chơi với bạn → Tạo phòng**, rồi bấm **Chép đường dẫn mời** để gửi. Bạn bè mở đường dẫn là mã phòng đã điền sẵn. Hoặc gửi mã 6 ký tự để họ tự nhập.
3. Chỗ trống có thể thêm máy, chọn mức Dễ, Vừa hay Khó. Chủ phòng chọn thời lượng rồi bấm **Bắt đầu**.

Lần đầu, Windows có thể hỏi về tường lửa. Hãy cho phép Node.js trên **mạng riêng (Private)**, nếu không bạn bè sẽ không vào được.

Chơi qua Internet: đưa thư mục này lên một máy chủ có Node.js, hoặc dùng mạng riêng ảo như Tailscale. Game chưa có tài khoản hay mật khẩu, ai có mã phòng khi ván chưa bắt đầu đều vào được.

Mất mạng giữa chừng: máy quản lý quán thay bạn. Mở lại trang, vào **Chơi tiếp** là nhận lại quán. Chỗ ngồi gắn với trình duyệt, nên hãy dùng đúng trình duyệt cũ.

## Cách chơi

Một ngày dài 3 phút: 2 phút mở cửa, 1 phút đóng cửa.

- **Mở cửa:** khách tự vào, nhân viên tự phục vụ. Bạn theo dõi, tuyển người, đổi giá, lên kế hoạch xây dựng.
- **Đóng cửa:** xem lãi lỗ và điểm nghẽn, mua đất, đấu giá, xây dựng, đào tạo.

Mẹo cho người mới:

- Quán bắt đầu có 500 xu, một đầu bếp và một phục vụ. Nên thuê thêm người dọn bàn và mua một bàn 4 chỗ để đón khách gia đình.
- Đọc phần **Điểm nghẽn** trong Báo cáo và sửa đúng chỗ đó trước.
- Quán cấp 5 thì được mở quán thứ hai. Vay ngân hàng để mở quán là hợp lý nếu trả được sớm.
- Kéo để di chuyển bản đồ, lăn chuột hoặc chụm hai ngón để phóng to.

| Việc | Cách làm |
|---|---|
| **Món ăn** | 4 hướng: châu Á, châu Âu, châu Mỹ, Trung Đông và châu Phi. Mỗi hướng 100 món (40 bình dân, 35 trung lưu, 25 sang trọng), học dần bằng xu. Thêm 4 món cơ bản có sẵn và 60 món của 5 loại quán phụ. |
| **Cấp quán** | Tăng khi phục vụ khách, tối đa 20. Số món bán cùng lúc tăng từ 4 đến 20. Món trung lưu mở ở cấp 8. |
| **Được công nhận** | Cấp 15 và danh tiếng từ 4,0 thì mời được nhà phê bình đến chấm một ngày. Đạt thì mở món sang trọng. |
| **Sao Bếp Vàng** | Đã công nhận, cấp 20, phòng rộng nhất và đủ xu. Tối đa 10 sao. Mỗi sao cho 5 đá quý, thêm 1 xu mỗi suất bán ra, đông khách hơn và không bị thâu tóm. |
| **Nhân viên** | 7 bậc C, B, A, S, SS, SSS, SSS+; mỗi bậc 5 sao; 10 cấp. Đủ 5 sao thì đập thẻ để lên bậc. |
| **Cửa hàng** | Bàn, ghế, bếp, đồ trang trí sàn và tường, kiểu lát sàn, kiểu tường. Bấm **Sắp xếp** để kéo thả, xoay, cất kho hoặc dùng mẫu có sẵn. |
| **Khu đặc biệt** | Trung tâm, hành chính, nhà giàu chỉ bán qua đấu giá 5 ngày một phiên. Muốn xây cần quán đầu tiên cấp 15, cấp 10, hoặc được công nhận. |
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
- Nhà phê bình tốn 600 xu (nhân theo độ dài ván), chấm trong ngày và báo kết quả lúc đóng cửa. Trượt thì 3 ngày sau mới mời lại được.
- Cấp cao và nhiều sao thì đông khách hơn. Tiền lên sao được giữ nguyên trong tổng tài sản.
- Quán phụ bán 12 món riêng, có nhóm khách ăn vặt riêng, không có công nhận và Sao Bếp Vàng.
- Quán cùng loại ở gần nhau chia khách. Càng nhiều quán thì mở quán mới càng đắt và phí điều hành chuỗi càng cao.

**Cửa hàng và sắp xếp**
- Mua đồ, học món, lên sao nhân viên và đập thẻ có hiệu lực ngay. Mua đất, xây, mở rộng phòng, đào tạo đặt lúc mở cửa thì thành kế hoạch, tự làm khi đóng cửa.
- Đồ mới mua tự vào chỗ trống, hết chỗ thì vào kho. Ghế tự xếp vào bàn. Mỗi cỡ phòng có giới hạn số bàn, bếp và đồ trang trí.
- Vị trí đồ chỉ để ngắm, không ảnh hưởng tốc độ. Chỉ lưu được khi có bếp, bàn, quầy, tủ lạnh và mọi thứ đều có lối đi.
- Bán lại đồ được 50% xu. Đồ mua bằng đá quý thì bỏ đi không được hoàn.
- Đá quý chỉ kiếm được trong ván, chỉ mua đồ trang trí, không đổi thành xu và không tính vào tài sản.

**Đất và xây dựng**
- Nếu không có đối thủ nào kề lô đất thì mua được ngay. Nếu có, chờ 8 giây xem ai cùng muốn; từ hai người trở lên thì đấu giá.
- Người đăng ký trước được tính là đang dẫn đầu ở giá khởi điểm. Tiền đang dẫn đầu bị giữ lại, không tiêu việc khác được.
- Lô ở khu đặc biệt không ai mua thì vẫn thuộc thành phố và có thể lên sàn ở phiên sau.
- Công trình phụ phục vụ quán gần nhất của cùng chủ. Mỗi quán lo được tối đa 2 quầy mang đi. Mỗi người chỉ có một trường đào tạo.
- 2 và 4 người chơi bắt đầu đối xứng, ai cũng có một láng giềng gần. 3 người thì cách đều nhau.

**Thâu tóm và phá sản**
- Bên thâu tóm phải đặt cọc đủ tiền. Phí giữ đất là 30% giá đề nghị và nộp cho thành phố.
- Chủ đất không trả lời trong 30 giây thì coi như bán.
- Quán bị thâu tóm giữ nguyên cấp và đồ đạc, nhân viên về quán khác của chủ cũ. Món mà chủ mới chưa học thì bị bỏ khỏi thực đơn.
- Đất của người phá sản được đấu giá từng lô, khởi điểm 50% giá trị. Lô không ai mua thì thành phố thu hồi và phá công trình.

**Nhân sự**
- Lời mời việc được giữ kín 8 giây, ai trả lương cao nhất thì được, bằng nhau thì xét danh tiếng.
- Chỉ mời được nhân viên đối thủ khi họ đang chán nản. Kết quả chốt lúc đóng cửa, chủ cũ có thể tăng lương để giữ. Người từ bậc S trở lên thì phải bồi thường cho chủ cũ một nửa số xu đã đầu tư.

**Thời gian và online**
- Ván dài thì mọi khoản đầu tư đắt hơn và lên cấp chậm hơn, để cuối ván vẫn còn việc để làm. Riêng giá Sao Bếp Vàng giữ nguyên, nên 10 sao chỉ hợp với ván từ 10 giờ.
- Trong phòng chờ, mỗi người tự chọn hướng ẩm thực. Máy chọn hướng chưa ai dùng.
- Ván lưu từ bản cũ không mở được ở bản này.
- Khi người chơi đang có đấu giá, thâu tóm hoặc đăng ký đất, tốc độ tự về x1 để kịp quyết định.
- Bỏ phiếu chỉ tính người đang kết nối và chưa phá sản, trong 30 giây.
- Hết giờ, chỉ cần một người chọn kết thúc là ván kết thúc. Kết quả ở mốc cũ vẫn được giữ.
- Ván gia hạn giữ nhịp độ cũ. Chế độ Vô tận dùng nhịp của ván 100 ngày.
- Phòng không còn ai kết nối thì ván dừng lại chờ.

## Dành cho người phát triển

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy máy chủ và giao diện, tự tải lại khi sửa mã, ở <http://localhost:5173> |
| `npm test` | Toàn bộ kiểm thử |
| `npm run typecheck` | Kiểm tra kiểu |
| `npm run simulate -- 144` | Mô phỏng 144 ván toàn máy. Thêm `kho` hoặc `h=1,3` để lọc |
| `node scripts/perf.ts` | Đo tốc độ máy chủ khi thành phố có 100 quán |
| `npm run build` | Đóng gói giao diện vào `dist` |

| Thư mục | Nội dung |
|---|---|
| `src/shared/config.ts` | **Mọi con số cân bằng** |
| `src/shared/data/` | Món ăn (mỗi hướng một tệp), đồ trong cửa hàng, skill, thành tựu |
| `src/shared/rules/` | Luật chơi, không dính tới giao diện |
| `src/server/` | Máy chủ: phòng, bỏ phiếu, lưu ván. Giữ toàn bộ trạng thái và kiểm tra mọi lệnh |
| `src/client/theme.ts` | Màu, phông, khoảng cách dùng chung |
| `src/client/art/` | Hình SVG vẽ bằng mã, gồm 464 hình món ăn ghép từ khuôn và nguyên liệu |
| `src/client/scenes/` | Cảnh Phaser: quán ăn và bản đồ |

Máy chơi chỉ nhìn thấy đúng dữ liệu gửi cho người chơi (`viewFor`) và ra lệnh qua cùng một cửa (`applyAction`), nên không thể có tiền thưởng hay thông tin ẩn.

### Kết quả cân bằng

Mô phỏng 144 ván toàn máy, mỗi ván đủ bốn tính cách cùng độ khó, đổi chỗ ngồi đủ 24 cách. Không ván nào bị treo.

| Tính cách thắng | Tất cả | 1 giờ | 3 giờ | 10 giờ | Dễ | Vừa | Khó |
|---|---|---|---|---|---|---|---|
| Thích gom đất | 39% | 35% | 31% | 50% | 35% | 44% | 38% |
| Chăm chút nhà hàng | 19% | 17% | 19% | 23% | 21% | 23% | 15% |
| Săn nhân viên giỏi | 22% | 25% | 31% | 10% | 19% | 17% | 31% |
| Hay thâu tóm | 19% | 23% | 19% | 17% | 25% | 17% | 17% |

99% số ván chưa ngã ngũ trước nửa thời gian. "Ngã ngũ" ở đây nghĩa là ván đã kết thúc, hoặc người dẫn đầu lúc nửa ván có tài sản gấp đôi người thứ hai rồi thắng thật. Người dẫn đầu lúc nửa ván thua chung cuộc ở 35% số ván.

Hai điều nên biết: ván 1 giờ gần như không có thâu tóm giữa các máy (trung bình 0 vụ, so với 27 vụ ở ván 10 giờ), và "gom đất" có lợi thế ở ván rất dài. Bảng đầy đủ ở [docs/ket-qua-mo-phong.txt](docs/ket-qua-mo-phong.txt).

## Bản quyền

Toàn bộ hình ảnh và âm thanh được tạo bằng mã trong dự án. Phông Baloo 2 và Be Vietnam Pro dùng giấy phép SIL Open Font License. Phaser, Socket.IO và Vite dùng giấy phép MIT.
