/**
 * Hồ sơ nhân vật (16/12/2026): the detective-voice child's shelf of 30 people and characters,
 * 3 true things each = 90 days. Parents approved the text on 16/12/2026 (draft reviewed in the
 * project files); this repo copy names no child. Fact first, no guessing, no points, no streak.
 *
 * Keys are stable forever: a figure or a fact is only ever ADDED at the end, never removed,
 * renamed or reordered (the day schedule counts on the order).
 * Drawings: public/ho-so/<key>.svg (drawn for the app, no photos).
 */

export type Shelf = "world" | "baker" | "thinker";
export type Mood = "buc" | "nan" | "tap_trung" | "lo" | "bo_cuoc" | "buon";

export interface Fact {
  title: string;
  mood: Mood;
  story: string;
  /** "Bí kíp cho con": one small thing to try. */
  tip: string;
  source: string;
}

export interface Figure {
  key: string;
  name: string;
  /** Years; none for characters in books. */
  life?: string;
  role: string;
  shelf: Shelf;
  facts: readonly [Fact, Fact, Fact];
}

export const SHELVES: Record<Shelf, { name: string; emoji: string }> = {
  world: { name: "Người đổi thế giới", emoji: "🌍" },
  baker: { name: "Phố Baker 221B và sách", emoji: "🔍" },
  thinker: { name: "Nhà tư tưởng", emoji: "🏛️" },
};
export const SHELF_ORDER: readonly Shelf[] = ["world", "baker", "thinker"];

/** Chip order and words ("Hôm nay con thấy…"). */
export const MOODS: Record<Mood, string> = {
  buc: "Bực",
  nan: "Nản",
  tap_trung: "Mất tập trung",
  lo: "Lo, sợ thi",
  bo_cuoc: "Muốn bỏ cuộc",
  buon: "Buồn",
};
export const MOOD_ORDER: readonly Mood[] = ["buc", "nan", "tap_trung", "lo", "bo_cuoc", "buon"];

export const FIGURES: readonly Figure[] = [
  {
    key: "lincoln",
    name: "Abraham Lincoln",
    life: "1809–1865", role: "Tổng thống Mỹ",
    shelf: "world",
    facts: [
      { title: "Bức thư không gửi", mood: "buc", story: "Năm 1863 Lincoln giận một vị tướng để quân miền Nam rút đi, ông viết thư trách rất gắt rồi cất vào ngăn kéo; thư được tìm thấy sau khi ông mất, ghi “chưa bao giờ gửi, chưa bao giờ ký”.", tip: "bực thì viết ra cho nhẹ, nhưng để mai đọc lại rồi mới gửi.", source: "Thư gửi tướng Meade 14/7/1863, Thư viện Quốc hội Mỹ" },
      { title: "Tự học bằng sách mượn", mood: "nan", story: "Lincoln đi học tổng cộng chưa tới khoảng một năm; ông tự học bằng sách mượn, rồi tự học luật để thành luật sư.", tip: "không có điều kiện tốt nhất thì bắt đầu bằng thứ mình đang có.", source: "Britannica; Lincoln Home National Historic Site (NPS)" },
      { title: "Nhiều lần thua cử", mood: "bo_cuoc", story: "Trước khi làm tổng thống, Lincoln từng thua nhiều cuộc bầu cử, kể cả cuộc tranh cử Thượng viện năm 1858. Chính các buổi tranh luận năm đó làm cả nước biết tên ông.", tip: "một lần thua có thể là bước chuẩn bị cho lần sau.", source: "Britannica (Lincoln–Douglas debates)" },
    ],
  },
  {
    key: "edison",
    name: "Thomas Edison",
    life: "1847–1931", role: "Nhà phát minh",
    shelf: "world",
    facts: [
      { title: "Xưởng cháy năm 67 tuổi", mood: "nan", story: "Tháng 12/1914 đám cháy lớn thiêu nhiều tòa nhà trong xưởng của ông ở New Jersey; ông bắt tay dọn dẹp, xây lại và xưởng sớm chạy lại.", tip: "buồn một lúc, rồi hỏi: việc nhỏ nhất làm lại được ngay là gì?", source: "Thomas Edison National Historical Park (NPS)" },
      { title: "Bị nặng tai", mood: "lo", story: "Edison bị nặng tai từ nhỏ. Ông nói điều đó giúp ông tập trung vì ít bị tiếng ồn làm phân tâm.", tip: "điểm yếu đôi khi có mặt lợi, thử tìm xem.", source: "Britannica; Library of Congress" },
      { title: "Thử hàng nghìn vật liệu", mood: "bo_cuoc", story: "Để tìm dây tóc bóng đèn bền, nhóm của Edison thử hàng nghìn vật liệu, cuối cùng chọn sợi tre cacbon hóa.", tip: "mỗi lần thử sai là gạch được một khả năng.", source: "Smithsonian (Lighting a Revolution); NPS" },
    ],
  },
  {
    key: "curie",
    name: "Marie Curie",
    life: "1867–1934", role: "Nhà khoa học",
    shelf: "world",
    facts: [
      { title: "Đại học bí mật", mood: "bo_cuoc", story: "Ở Ba Lan thời đó con gái không được vào đại học, bà học ở “Đại học bay”, lớp học bí mật đổi chỗ liên tục.", tip: "đường chính bị chặn thì tìm đường vòng.", source: "nobelprize.org; Britannica" },
      { title: "Hai giải Nobel, hai ngành", mood: "nan", story: "Bà là người đầu tiên đoạt Nobel ở hai ngành khoa học khác nhau: Vật lý 1903 và Hóa học 1911.", tip: "giỏi một thứ không có nghĩa phải dừng ở đó.", source: "nobelprize.org" },
      { title: "Sổ tay vẫn còn phóng xạ", mood: "tap_trung", story: "Sổ ghi chép của bà đến nay vẫn còn phóng xạ, phải cất trong hộp chì; người muốn xem phải ký giấy cam kết.", tip: "ghi chép cẩn thận thì công sức của mình còn mãi.", source: "Bibliothèque nationale de France; Britannica" },
    ],
  },
  {
    key: "mandela",
    name: "Nelson Mandela",
    life: "1918–2013", role: "Tổng thống Nam Phi",
    shelf: "world",
    facts: [
      { title: "“Đại học Robben”", mood: "nan", story: "Trong nhà tù trên đảo Robben, tù nhân tự dạy nhau; Mandela học luật qua thư.", tip: "không đổi được hoàn cảnh thì chọn cách dùng thời gian trong hoàn cảnh đó.", source: "Nelson Mandela Foundation" },
      { title: "Bài thơ “Invictus”", mood: "lo", story: "Mandela hay nhắc bài thơ “Invictus” của W. E. Henley, câu cuối: “Tôi là thuyền trưởng của tâm hồn mình.”", tip: "chọn một câu nói làm “neo” khi lo lắng.", source: "Nelson Mandela Foundation; Poetry Foundation" },
      { title: "Học tiếng của người giam mình", mood: "buc", story: "Trong tù ông học tiếng Afrikaans, ngôn ngữ của những người cầm quyền thời apartheid, để hiểu họ và nói chuyện được với họ.", tip: "đang giận ai, thử hiểu họ nghĩ gì trước khi cãi.", source: "Nelson Mandela Foundation; Britannica" },
    ],
  },
  {
    key: "einstein",
    name: "Albert Einstein",
    life: "1879–1955", role: "Nhà vật lý",
    shelf: "world",
    facts: [
      { title: "“Trượt Toán” là chuyện bịa", mood: "lo", story: "Einstein học Toán rất giỏi từ nhỏ; chuyện ông trượt Toán là huyền thoại sai. Ông có trượt kỳ thi vào trường bách khoa Zurich lần đầu (năm 16 tuổi), nhưng điểm Toán, Lý vẫn cao.", tip: "trượt một kỳ thi không nói hết con là ai.", source: "Britannica; Einstein Papers Project (Caltech)" },
      { title: "Làm nhân viên văn phòng bằng sáng chế", mood: "nan", story: "Không xin được chỗ dạy đại học, ông làm ở Văn phòng Bằng sáng chế Bern; năm 1905, vẫn đang làm ở đó, ông công bố 4 bài báo làm thay đổi vật lý.", tip: "chưa ở chỗ mình mong vẫn làm được việc lớn.", source: "Britannica" },
      { title: "Thí nghiệm trong đầu", mood: "tap_trung", story: "Ông hay tưởng tượng “thí nghiệm tưởng tượng”, ví dụ đuổi theo một tia sáng.", tip: "bài khó thì vẽ hoặc tưởng tượng nó ra thành hình.", source: "Einstein, Autobiographical Notes; Britannica" },
    ],
  },
  {
    key: "rosa_parks",
    name: "Rosa Parks",
    life: "1913–2005", role: "Nhà hoạt động dân quyền Mỹ",
    shelf: "world",
    facts: [
      { title: "Không đứng dậy", mood: "buc", story: "Năm 1955 ở Montgomery, bà từ chối nhường ghế xe buýt cho người da trắng; cuộc tẩy chay xe buýt kéo dài 381 ngày sau đó.", tip: "bình tĩnh mà kiên quyết thường mạnh hơn la hét.", source: "Library of Congress; Britannica" },
      { title: "Không phải “chỉ vì mệt”", mood: "lo", story: "Bà viết rằng hôm đó bà không mệt về thể xác hơn mọi ngày; “tôi chỉ mệt vì phải nhượng bộ”.", tip: "gọi đúng tên cảm xúc giúp mình biết mình muốn gì.", source: "Rosa Parks, My Story (1992)" },
      { title: "Chuẩn bị từ trước", mood: "nan", story: "Trước đó nhiều năm bà đã làm thư ký cho tổ chức NAACP và đi học các lớp về quyền công dân.", tip: "khoảnh khắc “dũng cảm” thường đến từ chuẩn bị âm thầm.", source: "Library of Congress (Rosa Parks Papers)" },
    ],
  },
  {
    key: "gandhi",
    name: "Mahatma Gandhi",
    life: "1869–1948", role: "Lãnh đạo Ấn Độ",
    shelf: "world",
    facts: [
      { title: "Từng rất nhút nhát", mood: "lo", story: "Lúc trẻ Gandhi rụt rè đến mức lần đầu ra tòa làm luật sư ông đứng dậy mà không nói được câu nào.", tip: "run khi nói trước đông người là chuyện nhiều người từng trải qua.", source: "Gandhi, An Autobiography: The Story of My Experiments with Truth" },
      { title: "Đi bộ 390 km vì muối", mood: "bo_cuoc", story: "Năm 1930 ông đi bộ khoảng 24 ngày ra biển để tự làm muối, phản đối thuế muối; ngày càng nhiều người đi theo.", tip: "việc lớn đi được bằng nhiều bước nhỏ đều đặn.", source: "Britannica (Salt March)" },
      { title: "Một ngày im lặng mỗi tuần", mood: "tap_trung", story: "Nhiều năm ông giữ thói quen mỗi thứ Hai im lặng, chỉ viết giấy khi cần.", tip: "thử 20 phút “im lặng” không điện thoại trước khi học.", source: "Britannica; Gandhi Heritage Portal" },
    ],
  },
  {
    key: "leonardo",
    name: "Leonardo da Vinci",
    life: "1452–1519", role: "Họa sĩ, nhà phát minh",
    shelf: "world",
    facts: [
      { title: "Danh sách việc cần làm", mood: "tap_trung", story: "Sổ tay của ông có những danh sách như “tả cái lưỡi của chim gõ kiến”, “hỏi về cách đo Milan”.", tip: "tò mò điều gì thì ghi vào sổ, học xong bài rồi tìm hiểu.", source: "Walter Isaacson, Leonardo da Vinci (2017); British Library (Codex Arundel)" },
      { title: "Viết ngược", mood: "lo", story: "Ông thuận tay trái và thường viết chữ ngược từ phải sang trái, phải soi gương mới đọc dễ.", tip: "cách làm “khác người” không sao, miễn hợp với mình.", source: "British Library; Britannica" },
      { title: "Để dở rất nhiều việc", mood: "nan", story: "Leonardo nổi tiếng hay bỏ dở; bức Mona Lisa ông giữ bên mình và sửa trong nhiều năm.", tip: "chưa xong không có nghĩa là thất bại, cứ quay lại làm tiếp.", source: "Musée du Louvre; Isaacson (2017)" },
    ],
  },
  {
    key: "malala",
    name: "Malala Yousafzai",
    life: "sinh 1997", role: "Nhà hoạt động giáo dục",
    shelf: "world",
    facts: [
      { title: "Viết blog lúc 11 tuổi", mood: "lo", story: "Năm 2009 Malala viết nhật ký cho BBC tiếng Urdu bằng tên giả, kể về việc con gái bị cấm đi học ở Swat.", tip: "viết ra là một cách can đảm.", source: "BBC News; nobelprize.org" },
      { title: "Nobel trẻ nhất", mood: "nan", story: "Năm 2014, 17 tuổi, cô là người trẻ nhất từng nhận Nobel Hòa bình.", tip: "tuổi nhỏ vẫn làm được việc có ý nghĩa.", source: "nobelprize.org" },
      { title: "Vẫn đi học như mọi người", mood: "bo_cuoc", story: "Hôm được báo tin đoạt Nobel, cô đang ở lớp học tại trường và học hết buổi rồi mới phát biểu.", tip: "dù có chuyện lớn, việc học hằng ngày vẫn là việc của mình.", source: "BBC News (10/10/2014)" },
    ],
  },
  {
    key: "helen_keller",
    name: "Helen Keller",
    life: "1880–1968", role: "Nhà văn",
    shelf: "world",
    facts: [
      { title: "Chữ đầu tiên: “nước”", mood: "nan", story: "Mù và điếc từ 19 tháng tuổi, Helen hiểu chữ đầu tiên khi cô giáo Anne Sullivan đánh vần “w-a-t-e-r” vào tay cô dưới vòi nước.", tip: "một khoảnh khắc “à, hiểu rồi” có thể mở cả con đường.", source: "Helen Keller, The Story of My Life; American Foundation for the Blind" },
      { title: "Tốt nghiệp đại học", mood: "bo_cuoc", story: "Năm 1904 bà tốt nghiệp Radcliffe College, người mù–điếc đầu tiên có bằng cử nhân.", tip: "có người đồng hành (như cô Sullivan) thì việc khó dễ hơn nhiều.", source: "Perkins School for the Blind; AFB" },
      { title: "Từng rất hay nổi nóng", mood: "buc", story: "Hồi nhỏ Helen thường đập phá vì không nói được điều mình muốn. Khi có ngôn ngữ, cơn giận giảm hẳn.", tip: "nói được thành lời cảm xúc của mình giúp bớt giận.", source: "The Story of My Life; Perkins" },
    ],
  },
  {
    key: "ada_lovelace",
    name: "Ada Lovelace",
    life: "1815–1852", role: "Nhà toán học",
    shelf: "world",
    facts: [
      { title: "Chương trình máy tính đầu tiên", mood: "nan", story: "Năm 1843 bà viết phần ghi chú cho cỗ máy của Charles Babbage, trong đó có thuật toán thường được gọi là chương trình máy tính đầu tiên.", tip: "phần “ghi chú” đôi khi quan trọng hơn bài chính.", source: "British Library; Science Museum London" },
      { title: "“Khoa học thơ ca”", mood: "tap_trung", story: "Bà gọi cách nghĩ của mình là “poetical science”, trộn trí tưởng tượng với toán học.", tip: "môn khó, thử kết nối với thứ con thích.", source: "Ada Lovelace Day (Finding Ada); British Library" },
      { title: "Ốm nhiều mà vẫn học", mood: "bo_cuoc", story: "Hồi nhỏ bà bị liệt một thời gian sau bệnh sởi, phải nằm nhiều tháng nhưng vẫn học.", tip: "ngày mệt thì học ít đi, đừng bỏ hẳn.", source: "Britannica; Science Museum London" },
    ],
  },
  {
    key: "galileo",
    name: "Galileo Galilei",
    life: "1564–1642", role: "Nhà thiên văn",
    shelf: "world",
    facts: [
      { title: "Tự làm kính thiên văn", mood: "nan", story: "Nghe tin có ống nhòm ở Hà Lan, năm 1609 ông tự mài kính làm cái tốt hơn và thấy 4 vệ tinh của sao Mộc.", tip: "thấy ý hay của người khác thì học và làm tốt hơn.", source: "Britannica; NASA" },
      { title: "Ghi chép đều mỗi đêm", mood: "tap_trung", story: "Ông vẽ vị trí các “ngôi sao” quanh sao Mộc nhiều đêm liền mới hiểu chúng quay quanh sao Mộc.", tip: "ghi đều đặn mỗi ngày một chút thì mới thấy quy luật.", source: "Sidereus Nuncius (1610); NASA" },
      { title: "Bị xét xử vì nói Trái Đất quay", mood: "buc", story: "Năm 1633 ông bị tòa án dị giáo buộc rút lại ý kiến và bị quản thúc tại gia; năm 1992 Giáo hội chính thức thừa nhận sai lầm.", tip: "đúng mà chưa được công nhận thì kiên nhẫn.", source: "Britannica; Vatican (1992)" },
    ],
  },
  {
    key: "holmes",
    name: "Sherlock Holmes",
    role: "Thám tử trong truyện của Conan Doyle",
    shelf: "baker",
    facts: [
      { title: "Lấy mẫu từ một thầy giáo dạy y", mood: "tap_trung", story: "Doyle lấy bác sĩ Joseph Bell, thầy dạy ông ở Edinburgh, làm mẫu: thầy nhìn bệnh nhân vài giây là đoán được nghề và nơi họ vừa đi qua.", tip: "mất tập trung thì chơi trò Holmes: kể 3 chi tiết quanh mình con chưa để ý.", source: "Arthur Conan Doyle Encyclopedia; Britannica" },
      { title: "“Căn gác trong đầu”", mood: "lo", story: "Trong Cuộc điều tra màu đỏ (1887), Holmes nói não như căn gác nhỏ, phải chọn kỹ đồ đặt vào.", tip: "trước kỳ thi chọn 3 phần quan trọng nhất cho chỗ tốt nhất trong “căn gác”.", source: "A Study in Scarlet, chương 2" },
      { title: "“Elementary, my dear Watson” không có trong truyện", mood: "nan", story: "Câu nổi tiếng này không xuất hiện trong truyện gốc nào; nó đến từ phim và kịch sau này.", tip: "điều “ai cũng biết” vẫn nên kiểm tra lại, đó là tinh thần thám tử.", source: "Britannica; Arthur Conan Doyle Encyclopedia" },
    ],
  },
  {
    key: "watson",
    name: "Bác sĩ John Watson",
    role: "Bạn và người kể chuyện của Holmes",
    shelf: "baker",
    facts: [
      { title: "Người kể chuyện", mood: "nan", story: "Gần như mọi truyện Holmes được kể qua lời Watson; người đọc thông minh lên cùng Watson.", tip: "không phải người giỏi nhất, con vẫn là người quan trọng trong nhóm.", source: "Britannica; Arthur Conan Doyle Encyclopedia" },
      { title: "Viết nhật ký điều tra", mood: "tap_trung", story: "Watson ghi chép mọi vụ án, nhờ vậy các vụ được “xuất bản”.", tip: "học xong viết 3 dòng tóm tắt, đó là “sổ vụ án” của con.", source: "A Study in Scarlet; The Sign of Four" },
      { title: "Vết thương chiến tranh", mood: "lo", story: "Watson từng bị thương ở Afghanistan và về London khi đang rất mệt mỏi, cô đơn; quen Holmes giúp ông có việc để say mê lại.", tip: "khi buồn kéo dài, có bạn đồng hành và một việc mình thích giúp rất nhiều.", source: "A Study in Scarlet, chương 1" },
    ],
  },
  {
    key: "conan_doyle",
    name: "Arthur Conan Doyle",
    life: "1859–1930", role: "Tác giả",
    shelf: "baker",
    facts: [
      { title: "Cho Holmes rơi xuống thác", mood: "bo_cuoc", story: "Năm 1893 ông chán Holmes nên cho nhân vật rơi xuống thác Reichenbach; độc giả phản đối dữ dội, khoảng 20.000 người hủy đặt tạp chí Strand. Mười năm sau Holmes trở lại.", tip: "chán thì đổi cách làm thường dễ hơn bỏ hẳn.", source: "Arthur Conan Doyle Encyclopedia; The Strand Magazine" },
      { title: "Bác sĩ vắng khách", mood: "nan", story: "Ông viết truyện Holmes đầu tiên khi là bác sĩ trẻ phòng khám vắng bệnh nhân, ngồi chờ thì viết.", tip: "thời gian “chết” có thể thành thời gian quý.", source: "Conan Doyle, Memories and Adventures (1924)" },
      { title: "Bản thảo bị từ chối nhiều lần", mood: "bo_cuoc", story: "Cuộc điều tra màu đỏ bị vài nhà xuất bản từ chối trước khi được in năm 1887 với tiền nhuận bút rất ít.", tip: "bị từ chối không có nghĩa bài của con dở.", source: "Arthur Conan Doyle Encyclopedia" },
    ],
  },
  {
    key: "irene_adler",
    name: "Irene Adler",
    role: "“Người phụ nữ” trong Vụ bê bối ở xứ Bohemia",
    shelf: "baker",
    facts: [
      { title: "Người duy nhất thắng Holmes", mood: "lo", story: "Trong truyện ngắn đầu tiên (1891), Irene đoán ra kế của Holmes và đi trước ông một bước.", tip: "bình tĩnh quan sát giúp con nhìn ra “bẫy” trong đề.", source: "A Scandal in Bohemia (1891)" },
      { title: "Holmes chỉ gọi là “người phụ nữ”", mood: "nan", story: "Từ đó Holmes kính trọng cô và gọi cô là “the woman”.", tip: "thua người giỏi hơn là cơ hội học, như Holmes.", source: "A Scandal in Bohemia" },
      { title: "Chỉ xuất hiện trong một truyện", mood: "tap_trung", story: "Irene chỉ có mặt trong đúng một truyện nhưng là nhân vật được nhắc nhiều nhất.", tip: "làm ít mà kỹ có khi để lại dấu ấn hơn làm nhiều mà vội.", source: "Britannica; Arthur Conan Doyle Encyclopedia" },
    ],
  },
  {
    key: "moriarty",
    name: "Giáo sư Moriarty",
    role: "Kẻ thù của Holmes",
    shelf: "baker",
    facts: [
      { title: "Thiên tài toán học", mood: "lo", story: "Moriarty được tả là giáo sư toán viết chuyên luận về định lý nhị thức, dùng trí óc vào việc xấu.", tip: "giỏi chưa đủ, quan trọng là dùng cái giỏi vào việc gì.", source: "The Final Problem (1893)" },
      { title: "Xuất hiện rất ít", mood: "tap_trung", story: "Kẻ thù nổi tiếng nhất này chỉ thật sự xuất hiện trong một truyện (Vấn đề cuối cùng), các truyện khác chỉ nhắc tới.", tip: "nỗi sợ trong đầu thường to hơn thực tế, kể cả nỗi sợ kỳ thi.", source: "Arthur Conan Doyle Encyclopedia" },
      { title: "Được tạo ra để kết thúc Holmes", mood: "nan", story: "Doyle tạo Moriarty chỉ để có cớ cho Holmes “chết”.", tip: "khi muốn dừng một việc, nói thẳng còn hơn tìm cớ.", source: "Conan Doyle, Memories and Adventures" },
    ],
  },
  {
    key: "poe",
    name: "Edgar Allan Poe",
    life: "1809–1849", role: "Cha đẻ truyện trinh thám",
    shelf: "baker",
    facts: [
      { title: "Truyện trinh thám đầu tiên", mood: "nan", story: "Án mạng ở phố Morgue (1841) với thám tử Dupin thường được coi là truyện trinh thám hiện đại đầu tiên, trước Holmes 46 năm.", tip: "ý tưởng mới ai cũng phải bắt đầu từ người đi trước.", source: "Britannica; Poe Museum" },
      { title: "Holmes chê Dupin", mood: "buc", story: "Trong truyện của Doyle, Holmes chê Dupin “kém cỏi”; ngoài đời Doyle lại rất ngưỡng mộ Poe.", tip: "nhân vật nói một đằng, tác giả nghĩ một nẻo, đọc kỹ mới thấy.", source: "A Study in Scarlet, chương 2; Arthur Conan Doyle Encyclopedia" },
      { title: "Cuộc đời nhiều mất mát", mood: "buon", story: "Poe mồ côi từ nhỏ và sống nghèo; ông biến nỗi buồn thành thơ như “The Raven”.", tip: "viết hoặc vẽ ra nỗi buồn giúp nó nhẹ bớt.", source: "Poetry Foundation; Britannica" },
    ],
  },
  {
    key: "christie",
    name: "Agatha Christie",
    life: "1890–1976", role: "Nữ hoàng truyện trinh thám",
    shelf: "baker",
    facts: [
      { title: "Học về thuốc trong chiến tranh", mood: "tap_trung", story: "Làm ở phòng thuốc bệnh viện trong Thế chiến I, bà hiểu rất kỹ các chất độc và dùng trong truyện.", tip: "việc đang học hôm nay có thể là nguyên liệu cho việc con thích sau này.", source: "Agatha Christie Ltd (agathachristie.com); Britannica" },
      { title: "Viết vì bị chị thách", mood: "nan", story: "Chị gái thách bà không viết nổi một truyện trinh thám. Bà viết Vụ án bí ẩn ở Styles; cuốn sách bị vài nhà xuất bản từ chối, rồi được in năm 1920 và mở đầu cho thám tử Poirot.", tip: "một lời thách nhỏ có thể là điểm bắt đầu; bị từ chối vài lần cũng là chuyện thường.", source: "Agatha Christie, An Autobiography (1977); agathachristie.com" },
      { title: "Mất tích 11 ngày", mood: "buon", story: "Năm 1926, sau khi mẹ mất và hôn nhân đổ vỡ, bà mất tích 11 ngày; sau này bà vẫn viết tiếp và thành tác giả tiểu thuyết bán chạy nhất mọi thời đại.", tip: "giai đoạn rất khó rồi cũng qua; cần thì nói với người lớn.", source: "Britannica; Guinness World Records" },
    ],
  },
  {
    key: "jules_verne",
    name: "Jules Verne",
    life: "1828–1905", role: "Nhà văn khoa học viễn tưởng",
    shelf: "baker",
    facts: [
      { title: "Dự đoán tàu ngầm, du hành Mặt Trăng", mood: "tap_trung", story: "Ông viết Hai vạn dặm dưới biển và Từ Trái Đất đến Mặt Trăng; nhiều nhà khoa học tên lửa sau này kể ông truyền cảm hứng cho họ.", tip: "tưởng tượng là bước đầu của khám phá.", source: "Britannica; NASA" },
      { title: "Đọc báo khoa học mỗi ngày", mood: "nan", story: "Ông ghi chép hàng nghìn phiếu tư liệu từ báo khoa học để truyện có cơ sở.", tip: "đọc và ghi phiếu nhỏ mỗi ngày tích lại thành kho kiến thức.", source: "Britannica; Société Jules Verne" },
      { title: "Bố muốn ông làm luật sư", mood: "lo", story: "Ông học luật theo ý bố nhưng lén viết kịch, rồi chọn con đường viết văn.", tip: "nói chuyện thật với bố mẹ về điều con thích.", source: "Britannica" },
    ],
  },
  {
    key: "tolkien",
    name: "J. R. R. Tolkien",
    life: "1892–1973", role: "Tác giả Chúa tể những chiếc nhẫn",
    shelf: "baker",
    facts: [
      { title: "Câu đầu tiên viết lên bài chấm", mood: "tap_trung", story: "Đang chấm bài thi, ông gặp một trang giấy trắng và viết lên đó: “Trong một cái lỗ dưới đất có một người Hobbit sống”.", tip: "ý hay có thể đến lúc làm việc chán nhất, nhớ ghi lại.", source: "Tolkien Estate; Humphrey Carpenter, J. R. R. Tolkien: A Biography" },
      { title: "Mất gần 12 năm", mood: "bo_cuoc", story: "Chúa tể những chiếc nhẫn viết từ khoảng 1937 đến 1949.", tip: "việc dài thì chia thành từng chương nhỏ.", source: "Tolkien Estate; Britannica" },
      { title: "Tự tạo ra cả ngôn ngữ", mood: "nan", story: "Ông thích ngôn ngữ đến mức tự sáng tạo tiếng Elf, rồi viết truyện để ngôn ngữ ấy “có nhà”.", tip: "niềm vui riêng có thể thành động lực cho việc lớn.", source: "Tolkien Estate; Britannica" },
    ],
  },
  {
    key: "socrates",
    name: "Socrates",
    life: "khoảng 470–399 TCN", role: "Triết gia Hy Lạp",
    shelf: "thinker",
    facts: [
      { title: "“Tôi biết là tôi không biết”", mood: "lo", story: "Socrates cho rằng mình khôn hơn người khác một chút chỉ vì ông biết mình chưa biết.", tip: "nói “con chưa hiểu chỗ này” là bước đầu để hiểu.", source: "Plato, Biện hộ của Socrates; Stanford Encyclopedia of Philosophy" },
      { title: "Dạy bằng câu hỏi", mood: "tap_trung", story: "Ông không giảng bài mà hỏi liên tục cho tới khi người kia tự nghĩ ra.", tip: "tự hỏi “vì sao?” 3 lần cho mỗi bài khó.", source: "Stanford Encyclopedia of Philosophy" },
      { title: "Không viết một chữ nào", mood: "nan", story: "Mọi điều ta biết về ông đến từ học trò như Plato viết lại.", tip: "giải thích bài cho người khác (bố mẹ, em) là cách học sâu nhất.", source: "Britannica" },
    ],
  },
  {
    key: "epictetus",
    name: "Epictetus",
    life: "khoảng 50–135", role: "Triết gia Khắc kỷ",
    shelf: "thinker",
    facts: [
      { title: "Từ nô lệ thành thầy", mood: "bo_cuoc", story: "Sinh ra là nô lệ, sau được tự do và mở trường dạy triết học.", tip: "xuất phát điểm không quyết định điểm đến.", source: "Britannica; Stanford Encyclopedia of Philosophy" },
      { title: "Trong tầm tay / ngoài tầm tay", mood: "lo", story: "Ông dạy: có điều trong tầm tay mình (mình nghĩ gì, cố gắng ra sao) và điều không (đề thi ra sao, người khác nói gì).", tip: "chia tờ giấy 2 cột, chỉ làm cột “mình làm được”.", source: "Enchiridion (Sổ tay), đoạn 1" },
      { title: "Không phải sự việc, mà là cách nghĩ", mood: "buc", story: "“Điều làm người ta khổ không phải sự việc, mà là ý nghĩ của họ về sự việc.”", tip: "đang bực, tự hỏi: mình đang nghĩ gì về chuyện này?", source: "Enchiridion, đoạn 5" },
    ],
  },
  {
    key: "marcus_aurelius",
    name: "Marcus Aurelius",
    life: "121–180", role: "Hoàng đế La Mã",
    shelf: "thinker",
    facts: [
      { title: "Nhật ký chỉ cho mình đọc", mood: "buon", story: "Ông viết ghi chép tự nhắc mình bình tĩnh, tử tế; cuốn Suy tưởng gần 1.900 năm sau vẫn được đọc.", tip: "viết vài dòng cho riêng mình giúp sắp xếp cảm xúc.", source: "Meditations; Britannica" },
      { title: "Viết giữa chiến trận", mood: "tap_trung", story: "Nhiều đoạn được viết khi ông ở doanh trại chiến tranh vùng sông Danube.", tip: "không cần chỗ hoàn hảo mới tập trung được.", source: "Britannica; Stanford Encyclopedia of Philosophy" },
      { title: "Lời nhắc buổi sáng", mood: "lo", story: "Ông tự nhắc mỗi sáng rằng hôm nay sẽ gặp người khó chịu, và chuẩn bị tinh thần để không nổi nóng.", tip: "sáng nay đoán trước 1 việc có thể làm con bực và chọn trước cách phản ứng.", source: "Meditations, quyển 2, đoạn 1" },
    ],
  },
  {
    key: "seneca",
    name: "Seneca",
    life: "khoảng 4 TCN–65", role: "Triết gia La Mã",
    shelf: "thinker",
    facts: [
      { title: "Ta khổ trong tưởng tượng nhiều hơn", mood: "lo", story: "“Chúng ta thường sợ nhiều hơn là đau thật; khổ trong tưởng tượng nhiều hơn ngoài đời.”", tip: "viết ra nỗi lo, rồi hỏi: chuyện này chắc chắn xảy ra chưa?", source: "Seneca, Thư gửi Lucilius, thư 13" },
      { title: "Thời gian không thiếu, chỉ bị phí", mood: "tap_trung", story: "Trong Về sự ngắn ngủi của đời người, ông viết đời không ngắn, chỉ là ta phí nhiều.", tip: "tắt thông báo 25 phút, xem làm được bao nhiêu.", source: "De Brevitate Vitae" },
      { title: "Đợi cơn giận nguội", mood: "buc", story: "Ông viết cả một cuốn về cơn giận và khuyên: cách chữa tốt nhất là trì hoãn.", tip: "bực thì đếm chậm tới 10 hoặc đi uống nước rồi mới nói.", source: "Seneca, De Ira (Về cơn giận)" },
    ],
  },
  {
    key: "khong_tu",
    name: "Khổng Tử",
    life: "551–479 TCN", role: "Nhà tư tưởng Trung Hoa",
    shelf: "thinker",
    facts: [
      { title: "Học mà luyện tập", mood: "nan", story: "Câu đầu sách Luận ngữ: “Học mà thường ôn luyện, chẳng phải vui sao?”", tip: "ôn lại bài cũ 10 phút làm kiến thức “của mình”.", source: "Luận ngữ, Học nhi 1.1" },
      { title: "Biết thì nói biết", mood: "lo", story: "“Biết thì nói là biết, không biết thì nói không biết, thế mới là biết.”", tip: "dám hỏi chỗ chưa hiểu, không phải giả vờ.", source: "Luận ngữ, Vi chính 2.17" },
      { title: "Ba người đi, có thầy ta", mood: "buc", story: "“Ba người cùng đi, ắt có người là thầy ta”: học điều tốt, tránh điều xấu.", tip: "bạn làm con bực cũng dạy con một điều.", source: "Luận ngữ, Thuật nhi 7.22" },
    ],
  },
  {
    key: "franklin",
    name: "Benjamin Franklin",
    life: "1706–1790", role: "Nhà khoa học, chính khách Mỹ",
    shelf: "thinker",
    facts: [
      { title: "Bảng 13 đức tính", mood: "nan", story: "Ông lập bảng 13 đức tính, mỗi tuần tập trung một cái và đánh dấu mỗi ngày mình vi phạm.", tip: "muốn đổi thói quen, chọn một cái mỗi tuần thôi.", source: "Franklin, Autobiography" },
      { title: "Câu hỏi buổi sáng và buổi tối", mood: "tap_trung", story: "Sáng ông hỏi “Hôm nay mình sẽ làm điều tốt gì?”, tối hỏi “Hôm nay mình đã làm điều tốt gì?”.", tip: "sáng chọn 1 việc quan trọng nhất, tối nhìn lại.", source: "Autobiography (bảng thời gian biểu)" },
      { title: "Bỏ học năm 10 tuổi", mood: "bo_cuoc", story: "Ông chỉ đi học khoảng 2 năm, sau tự học bằng đọc sách và viết lại bài báo hay theo ý mình.", tip: "bắt chước bài văn mẫu rồi viết lại bằng lời mình là cách luyện tốt.", source: "Autobiography; Britannica" },
    ],
  },
  {
    key: "frankl",
    name: "Viktor Frankl",
    life: "1905–1997", role: "Bác sĩ tâm thần Áo",
    shelf: "thinker",
    facts: [
      { title: "Câu nói không phải của ông", mood: "buc", story: "Câu “giữa kích thích và phản ứng có một khoảng trống” hay bị gán cho Frankl, nhưng không có trong sách của ông. Điều ông thật sự viết: người ta có thể lấy đi của mình mọi thứ, trừ một tự do cuối cùng là chọn thái độ của mình trước hoàn cảnh.", tip: "bị chọc tức, hít một hơi rồi tự hỏi: mình chọn phản ứng thế nào?", source: "Frankl, Man's Search for Meaning (Đi tìm lẽ sống); Viktor Frankl Institute" },
      { title: "Có “vì sao” thì chịu được", mood: "bo_cuoc", story: "Sống sót qua trại tập trung, ông kể người có lý do để sống dễ vượt khó hơn; ông trích Nietzsche: “Ai có một lý do để sống thì chịu được gần như mọi cách sống”.", tip: "viết ra lý do con học (cho mình, không cho ai khác).", source: "Frankl, Man's Search for Meaning (Đi tìm lẽ sống)" },
      { title: "Viết lại bản thảo bị mất", mood: "nan", story: "Bản thảo sách đầu tiên của ông bị mất khi bị bắt; ông viết lại trên giấy vụn trong trại.", tip: "mất bài làm thì làm lại, lần hai thường nhanh và tốt hơn.", source: "Man's Search for Meaning; Viktor Frankl Institute" },
    ],
  },
  {
    key: "william_james",
    name: "William James",
    life: "1842–1910", role: "Cha đẻ tâm lý học Mỹ",
    shelf: "thinker",
    facts: [
      { title: "Thói quen là bánh đà", mood: "nan", story: "Ông gọi thói quen là “bánh đà khổng lồ của xã hội”: lúc đầu khó đẩy, sau tự quay.", tip: "học cùng giờ mỗi ngày, vài tuần sau sẽ dễ hẳn.", source: "James, The Principles of Psychology (1890), chương “Habit”" },
      { title: "Hành động trước, cảm xúc theo sau", mood: "bo_cuoc", story: "James cho rằng làm như thể mình vui thì dần sẽ vui hơn.", tip: "chưa có hứng, cứ ngồi vào bàn làm 5 phút trước.", source: "James, “The Gospel of Relaxation” (1899)" },
      { title: "Chú ý là lựa chọn", mood: "tap_trung", story: "Ông viết: trải nghiệm của tôi là những gì tôi đồng ý chú ý tới.", tip: "cất điện thoại ra khỏi tầm mắt để “chọn” bài học.", source: "The Principles of Psychology, chương “Attention”" },
    ],
  },
  {
    key: "lao_tu",
    name: "Lão Tử",
    life: "thế kỷ 6 TCN, theo truyền thống", role: "Tác giả Đạo Đức Kinh",
    shelf: "thinker",
    facts: [
      { title: "Hành trình nghìn dặm", mood: "bo_cuoc", story: "“Hành trình nghìn dặm bắt đầu từ một bước chân.”", tip: "bài dài thì chỉ cần bắt đầu câu 1.", source: "Đạo Đức Kinh, chương 64" },
      { title: "Nước mềm thắng đá cứng", mood: "buc", story: "Lão Tử ca ngợi nước: mềm nhất mà thắng được cái cứng nhất.", tip: "mềm mỏng, bình tĩnh thường giải quyết được việc hơn cãi to.", source: "Đạo Đức Kinh, chương 78" },
      { title: "Biết đủ", mood: "lo", story: "“Biết đủ thì không nhục, biết dừng thì không nguy.”", tip: "học đủ giờ thì nghỉ, đừng thức khuya cố quá trước kỳ thi.", source: "Đạo Đức Kinh, chương 44" },
    ],
  },
];

export const findFigure = (key: string): Figure | undefined => FIGURES.find((f) => f.key === key);
