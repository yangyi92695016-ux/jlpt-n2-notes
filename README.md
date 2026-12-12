# JLPT N2 单词 · 日语能力考备考

给准备日本语能力测试（JLPT）N2 的中文母语学习者用的免费背单词网站：

- **每日单词**：N5～N2 共 4684 个词（N2 1738、N3 1649、N4 630、N5 667）。默认先学 N2 新增的词，再学 N3、N4、N5（顺序可以在设置里改，也可以只学 N2 或 N2+N3）；每一级里按常用程度排好，每天一组（默认 30 个，可调），每组按汉字词、和语名词、动词、形容词、副词、外来语……排在一起。已经会的词背的时候点「太简单」，一个月后才再出现。
- **背单词卡片**：看日语想意思、看中文想日语、打读音（罗马字或假名输入，专练汉字读音）、只听不看；不会 / 模糊 / 记得 三档评分，按 1、2、4、7、15、30、60 天间隔复习。
- **例句**：每个词都有带注音的例句和中文，可以朗读；注音可以关掉，用来练习读汉字。
- **测验**：按 N2「文字・語彙」的题型自动出题：汉字读音（漢字読み）、汉字写法（表記）、语境填空（文脈規定），以及看日语选意思、看中文选日语、听读音选意思；有文字词汇模拟和错题本。
- **汉字**：N5～N2 汉字（979 个）的音读、训读、笔画，以及词表里用到它的词。
- **考试**：N2 的科目、计分和合格线，考试倒计时，按剩下的天数建议每天背多少个词。
- 学习记录只存在浏览器本地，可以导出、导入备份；可以离线使用。

网址：<https://yangyi92695016-ux.github.io/jlpt-n2-notes/>

## 数据来源与许可

| 内容 | 来源 | 许可 |
| --- | --- | --- |
| N5～N2 词表 | Jonathan Waller 整理的 JLPT N5～N2 词表（[tanos.co.uk](https://www.tanos.co.uk/jlpt/)），经 [stephenmk/yomitan-jlpt-vocab](https://github.com/stephenmk/yomitan-jlpt-vocab) 对应到 JMdict 词条；同一个词出现在几级时算在最低的一级 | 词表 CC BY；对应表 CC BY-SA 4.0 |
| 读音、词性、常用度标记 | [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project)（EDRDG） | [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html) |
| 汉字读音、笔画 | [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project)（EDRDG），经 [davidluzgouveia/kanji-data](https://github.com/davidluzgouveia/kanji-data) 整理（只用 KANJIDIC 和 Waller 汉字级别） | CC BY-SA 4.0；kanji-data 为 MIT |
| 例句（标「Tatoeba #编号」的） | [Tatoeba](https://tatoeba.org/)，含假名标注和部分中文译文 | [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/) |
| 繁体译文转简体 | [OpenCC](https://github.com/BYVoid/OpenCC) 字表（只在构建时用） | Apache-2.0 |
| 中文释义、备注、标「本站原创」的例句、其余例句的中文译文 | 本站编写 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans) |
| 网站程序 | 本站 | MIT（见 [LICENSE](LICENSE)） |

`data/` 下的数据文件含 JMdict、KANJIDIC2 的内容，按 CC BY-SA 4.0 发布。练习题由程序按词表自动生成，不是 JLPT 真题。本站与 JLPT 的主办方（日本国际交流基金会、日本国际教育支援协会）及各地承办机构没有关系。

## 文件

```
index.html  sw.js  manifest.webmanifest
assets/js/core.js    数据、存储、间隔复习、学习计划、朗读、注音、罗马字输入、路由、题目组件
assets/js/drill.js   背单词卡片、复习页
assets/js/quiz.js    出题、测验、模拟、错题本、汉字页、考试页
assets/js/views.js   首页、每日单词、单词本、单词详情、搜索、设置、关于
assets/css/app.css
data/words.js data/kanji.js data/meta.js   构建生成，不要手改
tools/prep.js        预处理原始下载数据 → tools/vendor/*.json
tools/build.js       tools/vendor + tools/content → data/*.js，并给 index.html、sw.js 盖版本号
tools/content/*.txt  中文释义、备注、自编例句、例句译文（zh-01～12 是 N2 的词，zh-n3/n4/n5-* 是 N3～N5 的词，
                     zh-merge 是几级里都有、按最低一级写法重写的词）
tools/todo.js        列出还没写中文的词 → tools/review/todo-*.txt
tools/make-icons.js  生成 assets/icons/icon-192.png、icon-512.png
```

`tools/content/*.txt` 的格式（每行一条；数字是 JMdict 词条号，`s` 行是 Tatoeba 句子号）：

```
1234560|中文释义；第二个意思|备注（可省略）
s123456|Tatoeba 第 123456 句的中文译文（算在上面最近的那个词条里）
o1234560|自编例句，[漢字|かんじ] 是注音，【】标出这个词|中文译文
k1234560|改用的写法（必须是 JMdict 里这个词条的写法之一）
x1234560                       （不收这个词）
```

## 构建

需要 Node.js 18 以上，不需要安装任何依赖。

```sh
# 只在更新原始数据时运行（下载目录的内容见 tools/prep.js 开头的说明）
node --max-old-space-size=6144 tools/prep.js <下载目录>
# 改了 tools/content 或程序后运行：生成 data/*.js，更新版本号
node tools/build.js
# 改了图标时运行
node tools/make-icons.js
```

本地预览：在仓库目录运行任意静态服务器，例如 `npx http-server -p 8793 -c-1`，然后打开 <http://localhost:8793/>。
