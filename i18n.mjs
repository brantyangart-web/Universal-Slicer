// UI-only translations. Project values, file names and geometry diagnostics
// remain unchanged so projects can move between both languages.
const labels=new Map(`Open|打开
Add models|添加模型
Save project|保存项目
Right-click a support value to copy it, then right-click a model here to paste.|右键单击支撑数值复制，然后右键单击此处的模型粘贴。
Save|保存
Save as…|另存为…
Save a new project copy (Ctrl+Shift+S)|另存为新项目 (Ctrl+Shift+S)
Open folder after export|导出后打开文件夹
Open the destination folder once all STL files are saved.|所有 STL 文件保存成功后打开目标文件夹。
Replace existing STL files|替换已有 STL 文件
Uncheck to keep existing files and number new copies.|取消勾选可保留已有文件并为新副本编号。
Delete geometry…|删除几何体…
Preview removing a loose piece or trimming a tiny feature|预览删除碎片或修剪微小结构
Quick guide|快速指南
Export STL|导出 STL
Export|导出
Export separate models or combine the plate.|可逐个导出模型，也可整板合并导出。
Keep all parts in their print positions.|所有零件均保留在平台上的打印位置。
Export in print coordinates.|按打印坐标导出。
Per model|按模型分别导出
Combined plate|整板合并
Separate supports and rafts|支撑和底筏另存为一组
Save a matching support STL beside each model file.|在每个模型文件旁另存对应的支撑与底筏 STL。
Choose a folder. Each supported model gets a model STL and a matching support STL.|请选择文件夹。每个带支撑的模型分别生成模型和支撑两个 STL 文件。
Choose a folder. Each model gets one STL with its own supports and raft.|请选择文件夹。每个模型及其支撑和底筏合并为一个独立的 STL 文件。
Two aligned files, one for models and one for supports and rafts.|导出两个坐标对齐的文件，分别包含模型与支撑底筏。
One STL containing the models, supports and rafts.|整板的所有模型、支撑和底筏合并为一个 STL 文件。
Some contacts, shafts or model bounds need review. The current geometry will be exported unchanged.|部分触点、主干或模型范围需要检查。将按当前几何形状直接导出。
Printer|打印机
FDM tree|FDM 树状支撑
FDM trees|FDM 树状支撑
Rescue missed islands|自动补撑遗漏孤岛
Use short nozzle-width ribs from nearby branches or lower surfaces, then rescan.|从附近的分支或下方模型表面添加喷嘴宽度的短支撑，然后重新检测。
Trunk walls|主干连接壁
Off|关闭
Light|轻型
Medium|中型
Heavy|重型
Auto strength|自动强度
contact|触点
Compare resin angles|比较树脂打印角度
Try up to four complete layouts within the tilt limit. Review island and bridge counts before applying.|在倾角限制内测试最多四种完整布局，确认剩余孤岛和模型桥接数量后再应用。
Testing resin orientations|正在测试树脂打印角度
Both counts use fresh supports. Applying replaces all supports and solved markers on the active resin model.|两组数据均基于重新生成的支撑。应用会替换当前树脂模型的全部支撑和已处理的标记。
Smart resin supports|智能树脂支撑
Peel reinforcement (beta)|剥离加固（测试版）
Next Auto run only. Try new plate supports under concentrated loads and adjust automatic tips. Larger contacts may leave marks.|下次自动支撑时，在受力集中处尝试添加落地支撑并调整自动触点。较大触点可能留痕。
On the next Auto run, size contacts by load, prefer shared trunks and retry small islands. Plate only still requires separate feet.|下次自动支撑时，根据负载调整触点，优先共用主干并再次尝试微小孤岛。仅落地模式仍会保留独立底脚。
Color by strength|按强度着色
Show automatic load classes. Orange still means a geometry warning.|按自动分配的负载等级显示颜色，橙色仍代表几何警告。
Automatic load classes. Ungraded bridges and manual posts keep their normal size.|自动支撑的负载等级。未分级的桥接和手动支撑保持原始尺寸。
Normal branch range. Smart routing can reach up to 2.1 times farther around a blocked path.|常规分支距离。智能绕障时最远可达该距离的 2.1 倍。
Extended|延伸
Keep trunks separate above the base.|仅在底板处连接主干。
Connect short runs up to 5 mm to save travel with less material.|连接 5 mm 以内的相邻主干，减少空驶并节省材料。
Connect trunks up to 7 mm apart. Uses more material.|连接间距 7 mm 以内的主干。消耗更多材料。
Detail sampling|细节采样
Check offset grids and keep branches printable almost to the contact.|使用偏移网格复查孤岛，并将较粗的支撑延伸到接触点附近。
Add vertical sheets between nearby trunks. Reduces travel on some parts and may use more filament.|在相邻主干之间添加垂直薄壁。可减少部分零件的空驶，但可能增加耗材。
Allow slight edge contact|允许边缘轻微接触
Let short ribs touch sloping faces near the ends. Keep the central path clear.|允许短支撑两端的边缘少量接触斜面。中心路径仍须畅通。
connecting walls. Cut before removal.|片连接薄壁。拆除前请先剪开。
ribs may mark the surface. Check short contacts before printing.|个短支撑可能在表面留痕。打印前请检查接触位置。
Inspect next rib|检查下一个短支撑
Several islands remain. Try other print angles.|仍有较多孤岛。可尝试其他打印角度。
Check sliced paths|检查切片路径
Test the active part locally in Bambu Studio. Try extra contacts and compare before applying.|使用本机 Bambu Studio 测试当前模型。尝试补撑并比较结果，确认后再应用。
Rebuild trees and resolve flagged contacts before checking paths.|请先重建支撑树，处理有警告的触点，再检查路径。
Test with a 0.4 mm nozzle, 0.08 or 0.10 mm layers and zero or negative gap.|此测试需要 0.4 mm 喷嘴、0.08 或 0.10 mm 层高，接触间隙为零或负值。
Use local Bambu Studio defaults on this model only. Up to three temporary slices. No printing or upload. Extra contacts can leave marks.|仅对当前模型使用本机 Bambu Studio 默认参数进行最多三次临时切片。不会打印或上传。新增触点可能留下痕迹。
Run check|开始检查
Checking extrusion paths|正在检查挤出路径
Original layout kept.|已保留原始布局。
Apply contacts|应用补撑
Slicer warning. Review layers before printing.|切片程序发出警告，请在打印前逐层检查。
Check your final print profile separately.|请使用最终打印配置单独检查。
Bambu Studio was not found in Program Files.|在 Program Files 下未找到 Bambu Studio。
Bambu Studio could not slice the test plate.|Bambu Studio 无法对测试平台进行切片。
The test plate needs a grounded layout within 184 × 184 mm.|测试要求支撑接触底板，且布局在 184 × 184 mm 范围内。
Unsupported toolpath format.|不支持该路径格式。
Unsupported test slice.|不支持该测试切片。
Compare FDM poses|比较 FDM 打印角度
Test different angles and support layouts. Preview the result before applying.|测试不同的角度和支撑布局。确认后再应用。
Applying replaces supports and solved markers on the active FDM model.|应用后将替换当前 FDM 模型的支撑和已处理的标记。
Only the active FDM model will move.|仅移动当前 FDM 模型。
Testing FDM orientations|正在测试 FDM 打印角度
Apply best layout|应用推荐布局
Plate + trees|落地 + 树状
Allow cut-away routes|允许需剪断的路径
Use offset plate routes when the whole tree cannot slide out. These may need cutting.|整棵树无法直接取出时，尝试偏移落地路径。可能需要剪断才能移除。
plate routes may need cutting|条落地路径可能需要剪断
Cut to remove|需剪断
Each contact gets its own foot. No automatic bridges or shared trunks.|每个触点独立落地，不自动生成桥接或共用主干。
Bridge size|桥接尺寸
Add and Surface grow FDM trees. Plate keeps a separate foot. Bridge and Stick use flat pads.|添加和涂刷均生成 FDM 树状支撑，落地工具可单独生成底脚。桥接和双头支撑使用扁平触点。
Exceeds maximum branch tilt|超过分支最大倾角
Grow trees & check|生成树状支撑并检测
Regenerate organic FDM trees and scan the active model. Keep edited tips and individual supports.|为当前模型生成 FDM 树状支撑并检测孤岛，保留已编辑的触点和独立支撑。
Rebuild trees|重建支撑树
Clear trees|清除支撑树
Add tree tip|添加树状支撑触点
Click a model face to add a contact and reroute the tree.|点击模型表面添加触点并重新规划支撑树。
Zero gap can leave marks. Use one layer for more separation.|零间隙可能留下印痕。可设为一层以方便分离。
Fill gaps with sticks|用短支撑补充细节
Try short branches for small island starts.|尝试用短分支支撑微小孤岛。
Connect feet|连接底脚
Join tree feet with low strips and thinner cut ties.|用低矮连接条和可剪断的细带连接树状支撑底脚。
Tree settings|树状支撑设置
Short line contacts|短线触点
Stretch the contact along one axis to help thin tips survive slicing.|沿单轴加长触点，以减少切片时细尖消失的情况。
Retry blocked paths|重试受阻路径
Search nearby faces for clear alternatives.|搜索附近可用的表面。
Maximum branch tilt|最大分支倾角
Measured from vertical. Larger angles reach farther sideways.|相对竖直方向的角度。角度越大，分支横向可达范围越大。
Tips per trunk|每个主干的触点数
Side clearance|侧向间隙
Rebuild after changing settings. Inspect separate manual supports before printing.|更改设置后请重建支撑树，打印前请检查手动支撑。
Trees need rebuilding. Saved geometry still uses the previous settings or mesh.|请重建支撑树。已保存的几何形状仍基于旧设置或旧模型。
Raft for individual posts|独立支撑底筏
Drag the green tip onto the model. The app checks the new route on release.|拖动绿色触点到模型上，松开后检查新路径。
Trunk offset|主干偏移
Offset X|X 偏移
Offset Y|Y 偏移
Apply offset|应用偏移
Set both offsets to zero to allow automatic merging.|两项偏移均设为零可自动合并。
Routing FDM trees|正在规划 FDM 树状支撑
Click a surface to grow a tree tip|点击表面添加树状支撑触点
Drag the tip to reroute it|拖动触点以重新规划
Delete removes this contact|按 Delete 删除此触点
New profile|新配置
Your other layout is saved in this project|另一套布局已保留在此项目中
Choose a profile for this export.|请选择本次导出的打印配置。
Models without this profile are skipped.|未创建此配置的模型将跳过。
All models included.|已包含所有模型。
Invalid process profile.|打印配置无效。
Invalid FDM tree layout.|FDM 树状支撑布局无效。
Invalid FDM tree settings.|FDM 树状支撑设置无效。
No clear FDM tree routes. Previous layout kept.|未找到可行的支撑树路径，已保留原布局。
A tree route is blocked. Previous layout kept.|支撑树路径受阻，已保留原布局。
A tree contact moved off the model. Repair supports first.|树状支撑触点已脱离模型，请先修复支撑。
A tree tip already exists here.|此处已有树状支撑触点。
No further tree routes. Try short sticks on the remaining islands.|没有更多树状支撑路径，请尝试用双头支撑补充剩余孤岛。
Too low for the tree base. Raise the model or clear its FDM trees.|支撑树底部空间不足，请抬高模型或清除 FDM 支撑树。
Too many targets. Increase spacing.|触点过多，请增大间距。
Over 450 contacts. Increase spacing.|触点超过 450 个，请增大间距。
Auto orient|自动定向
Tilt limit|倾角限制
Comparing orientations|正在比较摆放方向
Projected overhang area|悬垂投影面积
Apply orientation|应用方向
The current orientation scored best.|当前方向评分最高。
Applying clears supports on this profile. The other profile is unchanged.|应用后清除当前配置的支撑，另一套配置保持不变。
The other profile is unchanged.|另一套配置保持不变。
Whole plate|整个平台
Printer and custom size are remembered automatically.|自动记住打印机和自定义尺寸。
Save as default · FDM|保存为默认设置 · FDM
Save as default · Resin|保存为默认设置 · 树脂
Also saves layer height, nozzle diameter and FDM support types for new jobs.|同时为新任务保存层高、喷嘴直径和 FDM 支撑类型。
Also saves layer height for new jobs.|同时为新任务保存层高。
No size limit|不限尺寸
Custom size|自定义尺寸
Width X|宽度 X
Depth Y|深度 Y
Height Z|高度 Z
Outside build volume|超出打印范围
All models, supports and rafts fit within the bounds.|所有模型、支撑和底筏均在打印范围内。
View plate|查看整板
Arrange all|全部排版
Center on plate|平台居中
Move all models with their supports and rafts in XY. Leave 3 mm between footprints.|在 XY 平面上移动所有模型及其支撑和底筏，各组间隔 3 毫米。
No room for these rows. Try manual placement or a larger plate.|无法按行排下所有模型，请手动摆放或选择更大的平台。
Invalid build volume.|打印尺寸无效。
Unknown printer preset.|未知的打印机预设。
Invalid support attachment.|支撑连接无效。
Choose two different supports.|请选取两个不同的支撑。
Choose endpoints on the same model.|请在同一模型上选择端点。
Pick a visible support on this model.|请选择该模型上可见的支撑。
Click the model, a support or a focused island.|点击模型、支撑或当前聚焦的孤岛。
Click a model face for auto bridge|点击模型表面自动桥接
Click a support or Shift + click to pick both ends|点击支撑或按住 Shift 点击以手动选择两端
Pick two points on models or supports|在模型或支撑上选取两个端点
Pick two points on the model or existing supports (T)|在模型或已有支撑上选择两个端点（T）
Pick two points on the model or existing supports.|在模型或已有支撑上选择两个端点。
Click a model face for auto bridge. Click a support or Shift + click to pick both ends (B)|点击模型表面自动桥接，点击支撑或按住 Shift 点击可手动选取两端（B）
Choose A or B to replace an endpoint, or confirm.|选择 A 或 B 重新定位端点，或确认创建。
Manual bridge|手动桥接
Auto bridge|自动桥接
Pick two points for a bridge (B). Shift + B routes from one face.|选取两点创建桥接（B）。Shift + B 可点击一个面自动桥接。
Pick one model face to find a lower anchor (Shift + B)|点击一个模型表面，自动寻找下方落点（Shift + B）
Trunk Ø · Auto|主干直径 · 自动
Sizes only this bridge. Zero restores automatic sizing based on the two endpoints.|仅设置当前桥接的主干直径。输入零可按两端位置自动计算。
This bridge intersects the model. You can create it anyway or reposition an endpoint.|此桥接与模型相交。可以继续创建或调整端点位置。
Confirm or cancel the bridge before automatic placement.|自动生成前请先确认或取消桥接。
Model or support|模型或支撑
Create bridge|创建桥接
Enter to create|按回车创建
Bridge · Pick two points|桥接 · 选取两点
Removed with attached connectors|已同时移除与其相连的支撑
Join intersects model|连接段与模型相交
Lengthen short tips|加长短锥尖
Keep contacts in place and extend short automatic tapers where clear.|保持触点位置不变，在有空间时延长自动支撑的短锥尖。
Supports with longer tapers|已延长锥尖的支撑数
No short tips could be extended safely.|没有可以安全延长的短锥尖。
Update supports|更新支撑
Rerun the current algorithm on this model. Keep manual edits, painted supports and sticks. Undo with Ctrl+Z.|用当前算法重新生成此模型的支撑，保留手动修改、涂刷和双头支撑。可按 Ctrl+Z 撤销。
Updated supports|已更新支撑
No new routes found. Existing supports kept.|未找到新路径，保留原有支撑。
Shade overhangs|悬垂区域着色
Gold to orange marks downward faces at or above the threshold, including faces already supported. Use Below to inspect.|黄橙色表示达到角度阈值的朝下面，包括已有支撑的面。可切换到仰视图检查。
Select|选择
Box select (R)|框选（R）
Lasso select (Q)|套索选择（Q）
Lasso|套索
Add|添加
Surface|涂刷
Bridge|桥接
Stick|双头支撑
Erase|擦除
Fit|适配
Below|仰视
Islands|孤岛
Isolate|隔离
Check|检测
Support all|全部支撑
Tiny islands|微小孤岛
Off|关闭
Add here|在此添加
Snap here|吸附到此处
Snap anyway|仍然吸附
Mark solved|标记为已解决
Cancel|取消
Drop STL or OBJ models onto the plate|将 STL 或 OBJ 模型拖到打印平台上
Loops|\u8d70\u7ebf
Estimate perimeter lines at the nozzle diameter|\u6309\u55b7\u5634\u76f4\u5f84\u4f30\u7b97\u8d70\u7ebf
Look straight at the current layer|\u6b63\u89c6\u5f53\u524d\u5c42
Layer preview|逐层预览
Bottom up|从下往上
Replace|替换
Prepare|准备
Supports|支撑
Review|检查
Review →|检查 →
contacts|接触点
feet|底脚
Checked|检查完成
Model|模型
Active model|当前模型
Checks and edits apply to this model. Prepare shows the full plate.|检测和编辑仅作用于当前模型。切换到“准备”可查看整个平台。
Build plate|打印平台
Resin|光固化
Layer height|层高
Contact gap|接触间隙
−1 Embed|−1 嵌入
0 Touch|0 贴合
+1 Gap|+1 留空
Tip padding|触点嵌入深度
Negative layers embed the tip. Positive layers leave space.|负数表示触点嵌入模型的层数，正数表示预留的间隙层数。
Rounds to the nearest layer and updates Contact gap. Up to 12 layers.|四舍五入至整层并同步更新接触间隙，最多 12 层。
Check for fusion or breakthrough on thin walls.|注意粘连，避免穿透薄壁。
Rebuild trees to apply all settings.|请重建支撑树以应用全部设置。
Invalid FDM contact gap.|FDM 接触间隙无效。
Rebuild trees before adjusting contact gap.|请先重建支撑树，再调整接触间隙。
layers|层
Nozzle diameter|喷嘴直径
Tip ≥ one nozzle width|触点直径不小于喷嘴直径
Support lift|模型抬升高度
This model will rise before supports are placed.|添加支撑前将自动抬升此模型。
Model placement|模型摆放
Move|移动
Scale|缩放
Ctrl+Z · Undo|Ctrl+Z · 撤销
Rotate|旋转
Drag the axes or rotation rings. Tips and branches follow the model. Feet stay on the plate.|拖动坐标轴或旋转环。触点和分支跟随模型，底脚留在平台上。
Move Z in whole layers|沿 Z 轴按整层移动
Remove|移除
Exact placement|精确摆放
Center X|中心 X
Center Y|中心 Y
Rotate X|绕 X 轴旋转
Rotate Y|绕 Y 轴旋转
Rotate Z|绕 Z 轴旋转
Bottom above plate|底部离平台高度
Apply placement|应用摆放
Reuse this layout|复用支撑布局
Export your revised mesh with the same origin, axes and scale. Replace keeps this placement, raft and all joint coordinates. Check orange supports in Review.|导出修改后的模型时请保留原点、坐标轴和缩放比例。替换会保留摆放位置、底筏和所有关节坐标。请在“检查”中查看橙色支撑。
Replace model|替换模型
Export in source coordinates|按原始坐标导出
Source to plate transform|原始坐标到平台坐标的变换
Copy transform|复制变换矩阵
Branch|分支
Model bridge|模型间桥接
Plate|平台支撑
Center|中心
Elbow|肘关节
Trunk Ø|主干直径
Center Ø|中心直径
Separate|分离
Join trunk|合并主干
Delete|删除
Snap contacts within 1 mm|吸附 1 mm 内的触点
Auto support & check|自动支撑并检测
Overhang threshold|悬垂角阈值
Support spacing|支撑间距
Minimum trunk Ø|最小主干直径
Join nearby trunks|合并相邻主干
Try sticks|尝试双头支撑
Try sticks on remaining islands|为剩余孤岛尝试双头支撑
Keep current supports. Try short sticks on unresolved islands. Review orange crossings.|保留现有支撑。为未解决的孤岛尝试添加短双头支撑。请检查橙色的相交项。
No nearby lower surface found for a stick. Try manual placement.|附近未找到合适的下方落点。请尝试手动放置。
Reinforce tall trunks|加固高支撑主干
Widen resin stems near the plate and add clear diagonal braces between slender trunks.|加粗靠近平台的树脂支撑主干，并在细长主干之间添加避开模型的斜撑。
Invalid bracing setting.|斜撑设置无效。
Invalid trunk brace.|主干斜撑无效。
Invalid trunk base.|主干底部无效。
Brace intersects model|斜撑与模型相交
Join distance|合并距离
Reinforce flat areas|加强平面支撑
Manual supports|手动支撑
Click on model|点击模型表面
Add support|添加支撑
Surface support|表面涂刷支撑
Stick · Pick two points|双头支撑 · 选取两点
New support size|新支撑尺寸倍率
Support settings|支撑设置
Trunk diameter|主干直径
Contact diameter|触点直径
Contact depth|接触深度
Broad base contact|底部大平面触点直径
Lower height band|底部高度占比
Automatic raft|自动底筏
Fitted to this model’s plate feet.|底筏已贴合当前模型的支撑底脚。
Raft skipped for clearance. Raise the model or reduce the raft dimensions.|空间不足，已跳过底筏。请抬高模型或缩小底筏。
Appears with the first plate foot.|添加首个落地支撑时自动生成底筏。
Refit raft|重新拟合底筏
Add raft|添加底筏
Remove raft|移除底筏
Raft shape & rim|底筏形状与边缘
Hull|凸包
Box|矩形
Circle|圆形
Margin|外扩距离
Thickness|厚度
Flare|斜边宽度
Raised rim|边缘抬高
Support flat areas only|仅为平面添加支撑
Clear supports on active model|清除当前模型的支撑
Clear supports|清除支撑
Model replaced. Placement and supports kept.|模型已替换，摆放位置和支撑已保留。
Model extends below the plate.|模型部分位于平台下方。
Support reuse|复用支撑
Repair supports|修复支撑
Support checks|支撑检查
No detached contacts or model collisions detected.|未发现脱离的触点或与模型相交的支撑。
Show floating checklist|显示孤岛悬浮列表
Check islands|检测孤岛
Support islands|为孤岛添加支撑
Clear markers|清除标记
Scan after edits to refresh the list.|编辑后请重新检测以刷新列表。
Intentional FDM gaps can appear as islands.|FDM 预留的接触间隙可能显示为孤岛。
Open or inconsistent outlines. Fill and islands are approximate.|轮廓未闭合或不一致，填充和孤岛结果仅供参考。
Ignore below|忽略小于
Pixel pitch|像素间距
Surface Z|表面 Z
No surface found in this layer|本层未找到表面
Contact XYZ|接触点 XYZ
No surface found|未找到表面
Solved manually|手动解决
No markers left. Check again after edits.|没有剩余标记。编辑后请重新检测。
Check the layers to list unsupported areas.|检测各层，列出缺少支撑的区域。
Paint|涂刷
Brush Ø|笔刷直径
Normal limit|法线夹角上限
Contacts|接触点
Spacing|间距
Rim|边缘
Interior|内部
Rim spacing|边缘间距
Interior spacing|内部间距
Rim follows the painted outline. Lower spacing adds more tips.|边缘触点沿涂刷区域的轮廓分布。间距越小，触点越密。
Undo stroke|撤销笔画
Place supports|生成支撑
Large patch. Increase spacing or paint in smaller sections.|涂刷范围过大，请增大间距或分区涂刷。
Choose Rim or Interior to preview and place contacts.|勾选“边缘”或“内部”来预览并放置触点。
Only checked groups will be placed. Blocked routes will be skipped.|仅生成已勾选的触点，自动跳过受阻的路径。
Near existing tips. Reduce spacing or paint another area.|靠近现有触点。请减小间距或涂刷其他区域。
Drag on the active model. Shift + drag erases paint.|在当前模型上拖动涂刷。按住 Shift 拖动可擦除。
Use point|使用此点
Straight stick|直线双头支撑
Two endpoints|两个端点
Pick on surface|在表面选点
This stick intersects the model. You can create it anyway or reposition an endpoint.|此支撑与模型相交。可以继续创建或调整端点位置。
Clear path. Check both ends, or choose A or B to reposition.|路径畅通。检查两个端点，点击 A 或 B 可重新定位。
Pick A or B again.|请重新选取 A 或 B。
Create stick|创建双头支撑
Create anyway|仍然创建
Open STL, OBJ or saved project (Ctrl+O)|打开 STL、OBJ 或已保存的项目（Ctrl+O）
Add one or more meshes to this plate|向当前平台添加一个或多个模型
Save model, settings and editable supports in a .uslice project (Ctrl+S)|将模型、设置和可编辑的支撑保存为 .uslice 项目（Ctrl+S）
Undo (Ctrl+Z)|撤销（Ctrl+Z）
Redo (Ctrl+Shift+Z)|重做（Ctrl+Shift+Z）
Select and drag supports (V)|选择并拖动支撑（V）
Click a surface to add a support using the current routing mode (A)|按当前模式点击表面添加支撑（A）
Always place a separate trunk to the build plate (G)|只添加直达平台的独立主干（G）
Click an underside to add a plate trunk|点击底面添加落地主干
Plate only|仅落地
Mixed|混合
Allow plate trunks, branches and model bridges.|允许落地主干、分支及模型间桥接。
Each new automatic support gets its own foot. Keep manual supports.|每个新增自动支撑均独立落地。保留手动支撑。
Build plate trunks|生成落地主干
Every new trunk goes to the plate. Manual supports stay. Blocked islands remain on the list.|新增主干全部落地。保留手动支撑，无法落地的孤岛留在列表中。
Add branches|补充分支
Fill gaps from existing trunks at 85% of support spacing. Keep every foot.|按支撑间距的 85% 从现有主干补充分支，保留所有底脚。
Add to plate|添加落地支撑
Convert to plate|转为落地支撑
Replace this support with a separate plate trunk at the same upper contact.|保留上方触点，将此支撑改为独立落地主干。
No clear path to the plate. Try another point or choose Bridge.|无法避开模型落地。请更换触点或使用桥接。
No clear path to the plate. Original support kept.|无法避开模型落地。已保留原支撑。
Converted to a plate trunk. The upper contact stays pinned.|已转为落地主干，上方触点位置保持不变。
No clear branch routes found. Current supports kept.|未找到可行的分支路径。已保留现有支撑。
Branches added|新增分支
Plate trunks added|新增落地主干
Islands remaining|剩余孤岛
Invalid plate support setting.|落地支撑设置无效。
Invalid plate bend.|落地主干折点无效。
Surface support · Paint an area for evenly spaced tips (S)|涂刷一片区域，均匀放置触点（S）
Click an underside to attach to a nearby trunk or a lower model surface (B)|点击底面，连接附近的主干或下方的模型表面（B）
Pick two surfaces, then confirm a straight stick (T)|选择两个表面后确认创建直线双头支撑（T）
Click a support to remove it (D)|点击支撑以删除（D）
Fit the job to the window (F)|适配窗口（F）
Toggle underside view (U)|切换仰视图（U）
Show or hide the floating island list (I)|显示或隐藏孤岛悬浮列表（I）
Hide other supports and the raft while placing or editing (O)|放置或编辑时隐藏其他支撑和底筏（O）
Toggle model|显示或隐藏模型
Toggle supports|显示或隐藏支撑
Wireframe overlay|\u7ebf\u6846\u53e0\u52a0
See supports through the model|透视查看模型内部的支撑
Island checklist|孤岛检查列表
Collapse or expand|收起或展开
Hide checklist|隐藏检查列表
Previous island|上一个孤岛
Place a support at the focused island|在当前孤岛添加支撑
Next island|下一个孤岛
Dismiss this island without adding a support. Saved with the project.|无需添加支撑，将此孤岛标记为已解决。状态随项目保存。
Clip the job at the indicated layer (L)|按指定层剖切（L）
Clip away lower layers and look up at the model (P)|隐藏下方各层并仰视模型（P）
Previous layer|上一层
Next layer|下一层
Layer number|层号
Load revised geometry with the same source coordinates and keep every support (Ctrl+R)|载入原始坐标相同的修改版模型并保留全部支撑（Ctrl+R）
Export the entire plate. Use Prepare for active-model source export.|导出整个平台。按原始坐标导出当前模型请前往“准备”。
Vertical space under the model|模型下方的垂直间隙
Height above the plate at the lowest point. Placing supports raises low models and preserves higher placements.|模型最低点到平台的距离。添加支撑时自动抬升过低的模型，已高于此高度的模型保持原位。
With supports, round vertical moves to a multiple of the layer height. Disable for exact heights.|已有支撑时，垂直移动量取层高的整数倍。关闭后可精确指定高度。
Active model and its supports in the original file frame. Includes its own raft.|按原始文件坐标导出当前模型及其支撑和底筏。
Zero restores automatic sizing. Loaded trunks may be thicker.|设为零可恢复自动尺寸。有分支的主干可能更粗。
Replace automatic supports on the active model, keep manual edits and scan it|替换当前模型的自动支撑，保留手动编辑并检测孤岛
Measured from vertical. Lower values support more slopes. Higher values focus on flatter undersides.|从垂直方向量起。角度越小，获得支撑的斜面越多。角度越大，越侧重接近水平的底面。
Smaller distances produce denser coverage.|间距越小，支撑越密。
Use smaller shafts in tight gaps. FDM nozzle and height limits still apply.|在狭窄区域使用更细的主干。FDM 仍受喷嘴直径和高度限制。
Group suitable paths onto shared feet|让路径相近的支撑共用底脚
Maximum horizontal distance between elbows. Longer branches still need enough height and a clear path.|肘关节间的最大水平距离。较长的分支仍需足够的高度和畅通的路径。
Add denser support around rims and across broad undersides|在边缘和大面积底面增加支撑密度
Paint evenly spaced contacts on a surface (S)|在表面涂刷均匀分布的触点（S）
Pick two exact model contacts, then confirm the straight connection (T)|在模型上精确选取两个触点，确认后直线连接（T）
Scale new manual supports. Sticks use their own center diameter.|调整新增手动支撑的尺寸倍率。双头支撑单独设置中心直径。
New auto supports receive larger tips near broad low surfaces.|在靠近底部的大平面上增大自动支撑触点。
Fit a raft to plate feet on this model. Turn off to remove it and use manual controls.|根据当前模型的底脚自动生成底筏。关闭可移除底筏并切换为手动设置。
Keep attached posts, replace detached contacts and support remaining islands. Undo with Ctrl+Z.|保留已连接的支撑，替换脱离的触点并为剩余孤岛添加支撑。按 Ctrl+Z 撤销。
Active model only. Reconnect orphan branches when possible and remove unroutable branches. Ctrl+Z undoes the cleanup.|仅处理当前模型。尽量重新连接失去主干的分支，其余移除。按 Ctrl+Z 撤销清理。
Try straight posts first, then offset, thin or bridge. Blocked routes stay on the checklist.|优先使用直立支撑，再尝试偏移、变细或桥接。受阻的路径会保留在检查列表中。
Support listed islands on the active model|为当前模型列表中的孤岛添加支撑
Diameter of the next stroke on the surface.|下一笔涂刷的直径。
Maximum tilt from the first face in each stroke. Lower values stay on flatter surfaces.|每笔相对起始面的最大倾角。角度越小，越能限制在平坦表面。
Include rim contacts in preview and placement|预览并放置边缘触点
Include interior contacts in preview and placement|预览并放置内部触点
Target spacing along each painted outline. Smaller values add more contacts.|沿每条涂刷轮廓的目标间距。间距越小，触点越多。
Minimum interior spacing. Smaller values add more contacts.|最小内部间距。间距越小，触点越多。
Route the visible contacts on this model (Enter)|为当前模型的可见触点生成支撑（回车）
Pick the focused island as the next endpoint|选择当前孤岛作为下一个端点
Inspect this cut or mark the island solved.|检查此剖面或将该孤岛标记为已解决。
Select an island in the floating list|请在悬浮列表中选择孤岛
Select a support first|请先选择支撑
Move this support’s upper tip to the focused island|将此支撑的上端触点移动到当前孤岛
Checking layers|正在检测各层
Checking supported layers|正在检测添加支撑后的各层
Applying island threshold|正在应用孤岛阈值
Reading model|正在读取模型
Adding models|正在添加模型
Preparing files|正在生成文件
Checking islands and placing supports|正在检测孤岛并生成支撑
Rebuilding detached supports|正在重建脱离的支撑
Placing supports|正在生成支撑
Routing painted supports|正在为涂刷区域生成支撑
Plate blocked|通往平台的路径受阻
Added a model bridge|已添加模型间桥接
Joined a nearby trunk|已连接到附近的主干
No clear bridge here.|此处没有畅通的桥接路径。
Not enough height above the plate for this gap.|模型高度不足以预留此间隙。
No clear bridge here. Try Add here for automatic routing.|无法桥接。请试用“在此添加”来自动寻找路径。
No clear plate or bridge route. No post added. Select a support and try Snap here.|落地和桥接路径均受阻，未添加支撑。请选择支撑并试用“吸附到此处”。
Plate and bridge blocked. Try a nearby face or a smaller minimum trunk.|落地和桥接路径均受阻。请尝试附近的表面或减小最小主干直径。
No clear route. Try a different patch or a smaller minimum trunk.|没有畅通的路径。请尝试其他区域或减小最小主干直径。
A support already touches this spot. Adjust its joints.|此位置已有支撑。可调整其关节。
Click a visible model surface or a focused island.|请点击可见的模型表面或当前孤岛。
Choose A or B to replace an endpoint, or confirm the stick.|选择 A 或 B 重新定位端点，或确认创建双头支撑。
Pick both endpoints first.|请先选取两个端点。
Choose two points at least 0.05 mm apart.|两点之间的距离至少应为 0.05 mm。
Supports moved with the model. Review clearance before printing.|支撑已跟随模型移动。打印前请检查间隙。
Place or cancel the painted area before adding a single support.|请先生成或取消涂刷支撑，再添加单个支撑。
The surface has changed. Check islands again to locate this face.|表面已变化。请重新检测孤岛以定位此面。
Check islands to refresh the surface.|请检测孤岛以刷新表面。
Select a support on the same model.|请选择同一模型上的支撑。
The tip is already here.|触点已在此处。
The shared trunk is missing.|找不到共用主干。
Too little height above the lower joint.|下关节上方的高度不足。
Select that model in the Supports panel before painting it.|请先在“支撑”面板中选择要涂刷的模型。
Place or cancel the painted area before automatic placement.|自动生成前请先确认或取消涂刷支撑。
Confirm or cancel the stick before automatic placement.|自动生成前请先确认或取消双头支撑。
No islands on the active model.|当前模型没有孤岛。
Copied matrix and source bounds|已复制矩阵和原始边界
Add supports with plate feet first.|请先添加落地支撑。
No clear route. Move this support first.|路径受阻。请先移动此支撑。
Choose an STL or OBJ revision.|请选择修改后的 STL 或 OBJ 文件。
Open another job?|打开其他项目？
Unsaved changes in the current project will be lost.|当前项目未保存的更改将会丢失。
Export with warnings?|仍有警告，是否导出？
Some contacts, shafts or model bounds need review. The current geometry will be exported unchanged.|部分触点、主干或模型边界需要检查。将按当前几何形状导出。
Export anyway|仍然导出
Got it|知道了
Cancelled|已取消
Island restored|已恢复孤岛
Covered areas stay hidden|已支撑的区域保持隐藏
Ctrl+Z to undo|按 Ctrl+Z 撤销
Approximate outlines|近似轮廓
Review support|请检查支撑
Adjust or undo|请调整或撤销
Previous endpoint restored|已恢复原来的端点
Intersection flagged in Review|相交已在“检查”中标记
Drag either end to adjust|拖动任一端点进行调整
Drag to paint|拖动涂刷
Shift + drag to erase|Shift + 拖动擦除
Enter to place|回车确认
Esc to cancel|Esc 取消
Drag the gizmo|拖动操纵器
MMB orbit|中键旋转
Shift + MMB pan|Shift + 中键平移
Wheel zoom|滚轮缩放
Drag a green endpoint to adjust the stick|拖动绿色端点调整双头支撑
Ctrl + wheel sizes|Ctrl + 滚轮调粗细
Gold pad moves XY|金色方块沿 XY 平面移动
Blue arrow adjusts Z|蓝色箭头调节高度
Green slides on surface|绿色触点沿表面移动
Click a support to edit|点击支撑进行编辑
Click an underside to add a support|点击底面添加支撑
Esc to finish|Esc 结束
Click an underside to find a nearby trunk or lower surface|点击底面，自动寻找附近主干或下方表面
Pick two model surfaces|选取两个模型表面
Enter creates the stick|回车创建双头支撑
Esc cancels|Esc 取消
Click a support to erase|点击支撑以擦除
White model|白色模型
Aqua supports|青色支撑
Red islands|红色孤岛
Open outline|轮廓未闭合
approximate fill|近似填充
Contact off surface|触点已脱离表面
Pick two distinct points|请选取两个不同的点
Too little height for the FDM gap|高度不足以预留 FDM 间隙
Too little height|高度不足
Inverted lower taper|下端锥体方向颠倒
Elbow below plate|肘关节低于平台
Shaft|主干
Foot|底脚
Upper taper|上端锥体
Lower taper|下端锥体
Connected support|关联支撑
No usable triangles found in this file.|文件中没有可用的三角面。
Choose a binary or ASCII STL, OBJ, or .uslice project.|请选择二进制或 ASCII STL、OBJ 或 .uslice 项目。
STL data is truncated.|STL 数据不完整。
Not a Universal Slicer project.|此文件不是 Universal Slicer 项目。
Invalid project or newer format.|项目无效或文件格式版本过新。
Invalid island threshold.|孤岛阈值无效。
Invalid print mode.|打印模式无效。
Invalid minimum trunk.|最小主干直径无效。
Invalid print profile.|打印配置无效。
Invalid print scale.|打印比例无效。
Invalid raft.|底筏无效。
Missing model raft outline.|模型缺少底筏轮廓。
Invalid automatic raft setting.|自动底筏设置无效。
Invalid support lift.|抬升高度无效。
Invalid brush setting.|笔刷设置无效。
Invalid support record.|支撑记录无效。
Invalid stick endpoints.|双头支撑端点无效。
Invalid plate model.|平台模型无效。
Invalid plate directory.|平台模型列表无效。
Invalid solved island locations.|已解决的孤岛位置无效。
Invalid scan markers.|检测标记无效。
Check the scale and lift. Expected 1–30,000 layers above the plate.|请检查比例和抬升高度。平台上方应有 1 至 30000 层。
Print bounds are too large.|打印范围过大。
Too many triangle spans. Increase layer height.|跨层三角面过多，请增大层高。
Raft|底筏
Project process|项目打印工艺
Connect a local MCP client|连接本地 MCP 客户端
Move (G)|移动 (G)
Rotate (R)|旋转 (R)
Scale (S)|缩放 (S)
Box select (B)|框选 (B)
Continue|继续
Pivot|枢轴
Move and rotate pivot|移动和旋转枢轴
World axes|世界坐标轴
Model axes|模型坐标轴
New pivot|新建枢轴
Edit pivot|编辑枢轴
Delete pivot|删除枢轴
Save pivot|保存枢轴
Align Z down|将 Z 轴朝下对齐
Rotate the selection so the blue axis points down. Keep current clearance.|旋转所选模型，使蓝色轴朝下，保持与平台的间距不变。
Move and Rotate use the active model's axes.|移动和旋转使用当前模型的枢轴设置。
Move and Rotate use the active model's axes for all selected parts.|移动和旋转所有选中部件时，使用当前模型的枢轴设置。
Click to pick. Drag arrows or rings to adjust the pivot. Hold Shift for fine control. Middle drag orbits the view.|单击选点，拖动箭头或圆环调整枢轴。按住 Shift 微调，中键拖动旋转视图。
Pivot name|枢轴名称
Face normal|面法线
3 points|三点定面
Origin only|仅设原点
Center origin|原点居中
Flip Z|翻转 Z 轴
Rotate about local axis|绕局部轴旋转
Rotation in degrees|旋转角度
Turn axis|旋转轴
Apply angle|应用角度
Add this angle to the current pivot orientation. Use a negative value to reverse direction.|在当前枢轴方向上叠加此角度。负值表示反向旋转。
Name this pivot.|请输入枢轴名称。
This name is already used.|此名称已被使用。
Pick a face to set the origin and point Z along its normal.|点击一个面设置原点，Z 轴将沿该面的法线方向。
Pick the origin, then a point along X, then the positive Y side.|依次点击原点、X 轴正方向上的点和位于 Y 轴正侧的点。
Pick a new origin while keeping these axes.|点击设置新原点，保持坐标轴方向不变。
Check the axes, adjust them or pick again.|请检查坐标轴方向，可继续调整或重新选取。
Click on the surface of the mesh.|请点击网格表面。
Pick a different point along X.|请沿 X 轴选择另一个点。
Pick a point toward positive X.|请在 X 轴正方向选取一点。
Pick a point on the positive Y side of your plane.|请在平面的 Y 轴正侧选取一点。
Choose distinct points away from the same line.|请选择三个不同且不共线的点。
Pick the third point farther from the X axis.|请在离 X 轴更远的位置选取第三个点。
Cut with a plane|平面切割
Disconnected pieces|独立部件
Minimum span|最小跨度
Smaller fragments stay with the largest piece. Zero separates every loose piece.|小于该跨度的碎片会保留在最大部件中。设为零可分离所有独立部件。
Preview loose pieces|预览独立部件
Split by plane|按平面分割
Pieces stay in place as independent models. Supports, rafts and island records for this model will be cleared in both processes. Ctrl+Z restores them.|各部件将成为独立模型并保留原位。两种打印工艺下此模型的支撑、底筏和孤岛记录都将清除。按 Ctrl+Z 可恢复。
Separate pieces|分离部件
Split model|分割模型
Cut position|切割位置
From minimum|距最小坐标
Seal cut faces|封闭切面
Each connected piece becomes a model. Colors are for preview only.|每个连通部件将成为一个模型。颜色仅用于预览。
Choose a position inside the model.|请在模型内部选择位置。
Splitting model|正在分割模型
Cut outline closed locally|切割轮廓已局部封闭
The source failed the closed-solid check. The cut outlines closed, but existing defects may remain. Inspect both pieces before printing.|原模型未通过封闭实体检查。切割轮廓已封闭，但仍可能存在原有缺陷。打印前请检查两个部件。
Keep split|保留分割结果
The two surfaces have different connected pieces. Use a plane cut instead.|两个表面的连通部件不一致。请使用平面切割。
Cannot pair the cavity with its exterior. Use a plane cut.|无法将空腔与外壳匹配。请使用平面切割。
No separate pieces found. Reduce the minimum size or use a plane cut.|未找到独立部件。请减小最小跨度或使用平面切割。
Invalid cutting plane.|切割平面无效。
Cut outline is open or ambiguous. Move the plane, try Make manifold or uncheck Seal cut faces.|切割轮廓未闭合或不明确。请移动平面、尝试“修复为流形”或取消勾选“封闭切面”。
Choose a cut inside the model.|请在模型内部选择切割位置。
Checking islands|正在检测孤岛
Right-click to change type|右键更改类型
Shift-click to group|按住 Shift 点击编组
Drag to reroute|拖动以重新规划路径
Drag the selected tip onto the model. The app checks the new route on release.|请将选中的触点拖到模型上。松开鼠标后将检查新路径。
Choose A or B to replace an endpoint, or confirm.|选择 A 或 B 重新定位端点，或确认。
Pick A or B again.|请重新选择 A 或 B。
Clear path. Check both ends, or choose A or B to reposition.|路径畅通。请检查两端，或选择 A 或 B 重新定位。
Scanning thin areas|正在扫描过薄区域
Apply to FDM|应用到 FDM
Thin areas|过薄区域
Longest span first|按跨度从大到小排列
Choose an area…|选择区域…
Focus|聚焦
Fit model|显示完整模型
Add area|添加区域
Pick|点选
Brush +|涂刷添加
Brush radius|笔刷半径
Grow by brush radius|按笔刷半径扩选
Undo brush|撤销涂刷
Clear all|全部清除
Outward per side|每侧向外加厚
Show marks|显示标记
Compare original|对比原模型
Click orange to toggle an area. Brush across the surface to extend it. Middle drag to orbit, right drag to pan, wheel to zoom.|点击橙色区域选中或取消选中。在表面涂刷可扩选。中键拖动旋转视图，右键拖动平移，滚轮缩放。
Only FDM changes. Check gaps, clearance and support contacts before printing.|仅修改 FDM 网格。打印前请检查间隙、净空和支撑触点。
Pick an area or brush a detail.|请选择区域或涂刷细节。
No safe expansion here. Grow your selection or reduce the amount.|此处无法安全加厚。请扩大选区或减小加厚量。
FDM mesh updated|已更新 FDM 网格
Check support contacts and slice again|请检查支撑触点并重新切片
Invalid thin feature settings.|过薄特征设置无效。
Expansion must be between 0 and 2 mm.|加厚量必须在 0 到 2 mm 之间。
Could not preserve the face directions. Reduce the expansion.|无法保持面朝向。请减小加厚量。
Mesh worker failed.|网格处理失败。
Value outside the supported range.|数值超出支持范围。
No usable component.|没有可用的部件。
Wall is too thin for this model size. Increase the wall thickness.|相对于模型尺寸，壁厚过薄。请增加壁厚。
Operation produced no closed geometry.|操作未生成封闭几何体。
Mesh is open or inconsistent. Preview Rebuild solid first.|网格未封闭或存在不一致。请先预览“重建实体”。
Could not close every edge. In Clean up, increase Max opening or Weld distance and preview Make manifold. Use Rebuild solid only if necessary.|仍有边未封闭。请在“清理”中增大最大开口或焊接距离，预览“修复为流形”。必要时再使用“重建实体”。
This cut could reach another damaged part. Shorten it or repair the mesh.|切割可能触及其他破损部位。请缩短深度或修复网格。
The cut crosses an open edge. Move it, shorten the depth or repair the opening first.|切割穿过未封闭的边。请移动切割位置、减小深度或先修复开口。
Surface changed. Check islands again.|模型表面已改变。请重新检测孤岛。
This is an inner wall. Check the hollow model instead.|此处是内壁。请检查抽壳后的模型。
Cannot remove the outer wall.|无法移除外壁。
Too large for a local trim. Try a support instead.|区域过大，无法局部修剪。请尝试添加支撑。
Cannot isolate this detail safely. Try a support instead.|无法安全分离该细节。请尝试添加支撑。
Unknown mesh operation.|未知网格操作。
Choose a plane with solid material on both sides.|请选择两侧都有实体材料的平面。
Rebuild could not close this mesh. Try a different grid step.|重建后网格仍未封闭。请尝试其他网格步长。
Choose 1 to 64 holes.|请选择 1 至 64 个孔。
No space for this wall thickness.|空间不足，无法使用此壁厚。
No solid interior found.|未找到实体内部。
Hollowing still needs a closed surface. Increase Max opening or try Make manifold before Rebuild solid.|抽壳仍需要封闭表面。请增大最大开口，或在重建实体前尝试“修复为流形”。
All cavities are filled. Keep a chamber to hollow the model.|所有空腔均已填实。请至少保留一个空腔以抽壳。
No valid cavity formed. Try a smaller pitch.|未生成有效空腔。请减小步长。
Pick a valid model face.|请选择有效的模型表面。
Invalid drill direction.|钻孔方向无效。
No exit found. Choose another face or set a drilling depth.|未找到出口。请选择其他面或设置钻孔深度。
Lay on face|按面放平
Drop to plate|落到平台
Lay flat|放平
Click a flat face to put it on the plate. Middle drag to orbit, right drag to pan, wheel to zoom.|点击要贴合平台的平面。中键拖动旋转视图，右键拖动平移，滚轮缩放。
Another part extends below this face. Pick an outer flat face.|有其他部位低于此面。请选择外侧平面。
Green marks the face that will rest on the plate.|绿色表示将贴合平台的面。
Clear FDM supports?|清除 FDM 支撑？
Landing clears this model’s FDM supports, attached connectors and raft. Ctrl+Z restores them.|落到平台将清除此模型的 FDM 支撑、关联连接件和底筏。按 Ctrl+Z 可恢复。
Clear and land|清除并落到平台
Keep current height|保持当前高度
Add manual and automatic supports without raising this model. Turn off to use support lift.|手动和自动添加支撑时不抬升模型。取消勾选则使用支撑抬升高度。
Tree feet avoid the base. Blocked overhangs stay unsupported.|树状支撑脚会避开底座。无法布置支撑的悬垂区域会保持无支撑状态。
Supports will lift this model. Enable Keep current height to leave it on the plate.|添加支撑会抬升此模型。勾选“保持当前高度”可让模型留在平台上。
Choose an overhang above the first layer.|请选择首层上方的悬垂面。
Width|宽度
Height|高度
Fit plane|铺满模型
Drag the handles. Cover a complete section inside the blue rectangle. Middle drag orbits the view.|拖动控制柄，让蓝色矩形完整覆盖要切割的截面。中键拖动旋转视图。
Plane edge crosses the model. Resize or move the plane around a complete section.|切割平面边缘穿过模型。请缩放或移动平面，完整覆盖所需截面。
This cut does not separate the model. Include the other connections or move the plane.|本次切割无法分离模型。请覆盖其他连接处或移动平面。
The rectangle misses the section. Move it onto the model.|矩形未覆盖截面。请将其移到模型上。
Part of the model is below the plate. Drop to plate first.|部分模型低于平台。请先使用“落到平台”。
Elephant foot|象脚底座`.split('\n').map(row=>row.split('|')))

const guide='使用毫米和 Z 轴向上的 STL 或 OBJ 文件。拖入多个文件可添加模型。“准备”显示整个平台。在“支撑”中选择一个模型，检测和编辑仅作用于该模型。设置模型抬升高度后，选择“自动支撑并检测”。在树脂模式下选择“仅落地”并点击“生成落地主干”，再按需点击“补充分支”。按 G 可手动添加落地支撑。选中分支、桥接或双头支撑后点击“转为落地支撑”，上方触点会保持不变。系统会为孤岛和大平面生成支撑，并根据落地支撑添加底筏。中键旋转，Shift + 中键平移，滚轮缩放。左右拖动数字框可调节数值。选择支撑，拖动金色方块移动主干，蓝色箭头调节高度，绿色端点沿表面移动。Ctrl + 滚轮调粗细。U 切换仰视图。S 开启表面涂刷，金色菱形为边缘触点，淡紫色圆点为内部触点。分别调整两组间距，法线夹角限制每笔可覆盖的坡度。Shift + 拖动擦除，回车生成支撑。B 开启手动桥接，T 开启双头支撑。选取两端后可切换类型，保留端点。Ctrl + 滚轮调节粗细，回车确认。Shift + B 可自动寻找下方落点。I 打开孤岛列表。点击某行定位表面，再点击金色目标或“在此添加”。选中支撑后可将触点吸附到孤岛。误报可标记为已解决。在“微小孤岛”中调整像素间距和面积阈值。L 切换逐层预览，P 从下往上剖切。O 隔离当前支撑。“检查”可移除相交的支撑。保存项目保留源模型和可编辑的支撑。替换时请使用相同的原始坐标。双头支撑和手动桥接均可连接模型或已有支撑。黄色到橙色表示超过阈值的悬垂区域。可在“检查”中加长短锥尖或更新支撑。在“准备”中选择打印机并可自动定向。树脂和 FDM 的支撑、姿态和孤岛分别保存。FDM 模式下点击“生成树状支撑并检测”，检查孤岛后可尝试短双头支撑。导出时选择所需配置，可按模型分别导出 STL 或合并整板，也可将支撑和底筏另存。'
const messages=[
 [/^Split model #(\d+) in both processes\. Other models stay in place\.$/,'在两种打印工艺中分割模型 #$1。其他模型保持原位。'],
 [/^Separate (\d+) pieces\?$/,'分离 $1 个部件？'],
 [/^((?:[XYZ]|Plane) = [-.\d]+ mm) on plate\. Seal new openings where possible\.$/,(_,s)=>s.replace('Plane','平面偏移')+'。将尽可能封闭新开口。'],
 [/^((?:[XYZ]|Plane) = [-.\d]+ mm) on plate\. Open cut leaves the cross sections uncapped\.$/,(_,s)=>s.replace('Plane','平面偏移')+'。切面将保持开放。'],
 [/^(\d+) models in place\. Select a piece to move it\. Ctrl\+Z to undo\.$/,'已就位 $1 个模型。选择部件即可移动。按 Ctrl+Z 撤销。'],
 [/^(\d+) candidate areas below ([.\d]+) mm\. Orange marks possible thin spots\. Green marks your selection\.$/,'找到 $1 个可能薄于 $2 mm 的区域。橙色表示可能过薄的位置，绿色表示选区。'],
 [/^([,\d]+) unpaired edges\. Thin spots may be missed\. Thickening does not close the mesh\.$/,'有 $1 条未配对的边，可能漏检过薄区域。加厚不会封闭网格。'],
 [/^([,\d]+) selected vertices$/,'已选择 $1 个顶点'],
 [/^(\d+) limited for clearance or face direction$/,'其中 $1 个受间隙或面朝向限制'],
 [/^(Brush \+|Erase) +\| +Radius ([.\d]+ mm)$/,(_,tool,r)=>translate(tool)+'  |  半径 '+r],
 [/^(\d+) layers$/,'$1 层'],
 [/^Bridge #(\d+) created$/,'已创建桥接 #$1'],
 [/^Pick ([AB]) on the model or a support\. Change layers between picks if needed\.$/,'请在模型或支撑上选取 $1。选取两端时可切换层。'],
 [/^(\d+) model bridges$/,'$1 个模型桥接'],
 [/^([\d →]+) model bridges$/,'模型桥接 $1'],
 [/^(\d+) cut ties?$/,'$1 个可剪连接'],
 [/^(\d+) trunks?$/,'$1 个主干'],
 [/^(\d+) bases?$/,'$1 个底座'],
 [/^(\d+) sticks?$/,'$1 个短支撑'],
 [/^(\d+) ribs$/,'$1 个短支撑'],
 [/^(\d+) edge contacts$/,'$1 个边缘接触'],
 [/^([\d →]+) disconnected starts$/,'悬空起点 $1'],
 [/^([\d →]+) retract commands$/,'回抽指令 $1'],
 [/^Empty layer at ([\d.–]+) mm\. Check thin details or try a different angle\.$/,'$1 mm 处有空层。请检查过薄的细节，或尝试其他打印角度。'],
 [/^(\d+) extra contacts$/,'新增 $1 个触点'],
 [/^(\d+) poses$/,'$1 个角度'],
 [/^([\d →]+) islands remaining$/,'剩余孤岛 $1'],
 [/^(\d+) blocked targets$/,'$1 个受阻候选点'],
 [/^(\d+) \/ (\d+) models$/,'$1 / $2 个模型'],
 [/^Tree tip #(\d+)$/,'树状支撑触点 #$1'],
 [/^Bridge #(\d+) created$/,'已创建桥接 #$1'],
 [/^Pick ([AB]) on the model or a support. Change layers between picks if needed.$/,'在模型或支撑上选取 $1 点。两次选点之间可切换图层。'],
 [/^(\d+) sticks? added · (\d+) orange to review · (\d+) islands remaining$/,'已添加 $1 个双头支撑 · $2 个橙色支撑待检查 · 剩余 $3 个孤岛'],
 [/^Saved (.*)$/,'已保存 $1'],
 [/^Edit support settings and raft for (.*)$/,'编辑 $1 的支撑设置和底筏'],
 [/^Original file · (.*)\nFile origin on plate · (.*)\nOriginal bounds · (.*) to (.*)$/,'原始文件 · $1\n原点在平台上的坐标 · $2\n原始边界 · $3 至 $4'],
 [/^Supported models move in (.+) mm steps when enabled. XY moves freely.$/,'开启后，有支撑的模型按 $1 mm 整层移动。XY 平面可自由移动。'],
 [/^Only isolated single-layer areas under ([\d.]+) mm². Use your printer’s XY pitch. Set area to 0 to disable.$/,'仅过滤单层出现且面积小于 $1 mm² 的孤岛。请使用打印机的 XY 像素间距。面积设为 0 即可关闭。'],
 [/^Keep (\d+) attached supports. Replace detached ones and support uncovered islands.$/,'保留 $1 个已连接的支撑，替换脱离的支撑，并为其余孤岛添加支撑。'],
 [/^(\d+) island supports? need[s]? manual adjustment\..*$/,'有 $1 个孤岛支撑需要手动调整。橙色支撑存在间隙或触点问题。点击下方的相交项可透视查看。'],
 [/^Checked at ([\d.]+) mm\. Select a row .+?tip\.(.*)$/ ,(_,n,extra)=>'检测层高 '+n+' mm。点击列表项定位表面。误报可标记为已解决。已接受的相交支撑只计算尖端接触。'+translate(extra.trim())],
 [/^Scan after edits to refresh the list\. (.+)$/,(_,extra)=>labels.get('Scan after edits to refresh the list.')+translate(extra)],
 [/^Pick ([AB]) on the model. Change layers between picks if needed.$/,'在模型上选取 $1 点。两次选点之间可切换图层。'],
 [/^Sizes this stick only. Minimum ([\d.]+) mm( including the nozzle width)?\.$/,(_,n,nozzle)=>'仅调节此双头支撑。最小直径 '+n+' mm'+(nozzle?'，已考虑喷嘴宽度。':'。')],
 [/^Showing the first (\d+) of (\d+) islands\.$/,'共 $2 个孤岛，显示前 $1 个。'],
 [/^(\d+) of (\d+)$/,'$1 / $2'],
 [/^Model (\d+)$/,'模型 $1'],
 [/^([\d,]+) triangles$/,'$1 个三角面'],
 [/^(\d+) to review$/,'$1 项待检查'],
 [/^Overlap ([\d.]+) mm$/,'嵌入 $1 mm'],
 [/^Gap (.+) mm$/,'间隙 $1 mm'],
 [/^(\d+) detached$/,'$1 个脱离'],
 [/^(\d+) flagged$/,'$1 项异常'],
 [/^(\d+) markers$/,'$1 个标记'],
 [/^(\d+\+?) tips$/,'$1 个触点'],
 [/^(\d+) hidden$/,'已隐藏 $1 个'],
 [/^(\d+) islands?$/,'$1 个孤岛'],
 [/^(\d+) islands? remaining$/,'剩余 $1 个孤岛'],
 [/^Focus island (\d+)$/,'定位孤岛 $1'],
 [/^Surface XYZ (.+)$/,'表面 XYZ $1'],
 [/^Remove intersecting supports \((\d+)\)$/,'移除相交支撑（$1）'],
 [/^Support #(\d+)$/,'支撑 #$1'],
 [/^(\d+) placed$/,'已放置 $1 个'],
 [/^(\d+) on (\d+) flat areas?$/,'$2 个平面上放置了 $1 个'],
 [/^(\d+) blocked routes? skipped$/,'已跳过 $1 条受阻路径'],
 [/^(\d+) skipped$/,'已跳过 $1 个'],
 [/^(\d+) blocked$/,'$1 条路径受阻'],
 [/^(\d+) kept$/,'保留 $1 个'],
 [/^(\d+) removed$/,'已移除 $1 个'],
 [/^(\d+) added$/,'新增 $1 个'],
 [/^(\d+) supports retained$/,'已保留 $1 个支撑'],
 [/^(\d+) replaced nearby$/,'就近替换 $1 个'],
 [/^(\d+) intersecting removed$/,'已移除 $1 个相交支撑'],
 [/^(\d+) branches rerouted$/,'已重新连接 $1 个分支'],
 [/^(\d+) unsupported branches removed$/,'已移除 $1 个悬空分支'],
 [/^Island #(\d+) marked solved$/,'孤岛 #$1 已标记为已解决'],
 [/^Support #(\d+) snapped to the island$/,'支撑 #$1 已吸附到孤岛'],
 [/^Stick #(\d+) created$/,'已创建双头支撑 #$1'],
 [/^Contact Ø ([\d.]+ mm)$/,'触点直径 $1'],
 [/^Center Ø (.+)$/,'中心直径 $1'],
 [/^Actual shaft Ø (.+)$/,'实际主干直径 $1'],
 [/^Rotation\s+(.+)$/,'旋转   $1'],
 [/^([\d.]+) mm thick$/,'厚度 $1 mm'],
 [/^([\d.]+) mm flare$/,'斜边宽度 $1 mm'],
 [/^([\d.]+) mm margin$/,'外扩 $1 mm'],
 [/^([^·]+) (intersects|inside) model\.?$/,(_,name,how)=>translate(name)+(how==='inside'?'位于模型内部':'与模型相交')]
]
export function translate(s){
 if(!s||!/[a-z]{2}/i.test(s))return s
 if(labels.has(s))return labels.get(s)
 if(s.startsWith('Open STL or OBJ in millimeters'))return guide
 if(s.endsWith('.')&&labels.has(s.slice(0,-1)))return labels.get(s.slice(0,-1))
 for(const [pattern,result] of messages)if(pattern.test(s))return s.replace(pattern,result)
 if(s.includes(' · ')||s.includes('   /   '))return s.split(/(\s+·\s+|   \/   )/).map(translate).join('')
 return s
}

// Preserve the original nodes, listeners, keyboard focus, scroll position and
// paint history. Only newly rendered labels need translation in Chinese mode.
export function installLanguage(button){
 const cache=new WeakMap(),key='slicer.language'
 let chinese=false
 function label(node,attr){
  const value=attr?node.getAttribute(attr):node.data
  if(!value)return
  const old=cache.get(node)?.[attr]
  if(chinese&&old?.translated===value)return
  const next=chinese?value.replace(/^(\s*)([\s\S]*?)(\s*)$/,(_,a,s,b)=>a+translate(s)+b):
    old?.translated===value?old.english:value
  if(next===value)return
  if(chinese){
   if(!cache.has(node))cache.set(node,{})
   cache.get(node)[attr]={english:value,translated:next}
  }
  if(attr)node.setAttribute(attr,next)
  else node.data=next
 }
 function visit(node){
  if(node.nodeType===3){
   if(!node.parentElement?.closest('#language,[translate="no"],#name,#parts,#scopeList button,#solvedRows,script,svg'))label(node,'')
  }else if(node.nodeType===1&&node.id!=='language'&&node.localName!=='svg'){
   for(const attr of ['title','aria-label','placeholder'])if(node.hasAttribute(attr))label(node,attr)
   for(const child of node.childNodes)visit(child)
  }
 }
 const observer=new MutationObserver(records=>{
  for(const record of records){
   if(!record.target.isConnected)continue
   if(record.type==='attributes')label(record.target,record.attributeName)
   else for(const node of record.addedNodes)if(node.isConnected)visit(node)
  }
 })
 function set(zh){
  observer.disconnect()
  chinese=zh
  const lang=zh?'zh-CN':'en'
  document.documentElement.lang=lang
  button.querySelector('span').textContent=zh?'English':'简体中文'
  button.title=zh?'切换到英语':'Switch to Simplified Chinese'
  visit(document.body)
  if(zh)observer.observe(document.body,{subtree:true,childList:true,attributeFilter:['title','aria-label','placeholder']})
  window.desktop.language(lang)
  try{localStorage.setItem(key,lang)}catch{}
 }
 button.onclick=()=>set(!chinese)
 let saved
 try{saved=localStorage.getItem(key)}catch{}
 set(saved==='zh-CN')
}
