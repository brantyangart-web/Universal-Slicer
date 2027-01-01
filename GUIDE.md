# Universal Slicer 0.6.45

## Straight sticks

Select a stick to show two handles. Drag the turquoise **A** to move the lower end or the gold **B** to move the upper end. Both stay visible through neighboring supports and spread apart when viewed end-on. Stretching the stick extends the round shaft. Only the short model contacts taper. Check clearance when opening older projects because the shaft now occupies more space.

## Process-specific clearing and bridge controls

Clear FDM supports or Clear Resin supports affects only the current model and process. The other layout stays available when you switch back. Scaling still changes the shared source mesh and requires clearing both layouts after confirmation.

In Prepare, drag a scale handle outward by 360 pixels to double the size, or inward by the same distance to halve it.

Select a support and drag the centered gold ball in XY. Drag its blue arrow vertically to change Z. FDM tree edits move the connected sections together. Rebuilding a tree recalculates its joints.

On a selected bridge, drag the lower gold ball to shift the lower elbow sideways and the cyan arrow to adjust its height. The upper ball and blue arrow adjust only the upper elbow. Drag the shaft to move both sideways. For a straight stick, choose **Convert to bridge with elbows** to make its two joints editable. Check the new shape and any clearance warnings. Ctrl+Z restores the straight stick.

## 0.6.42

## Prepare and export

Use Ctrl+C and Ctrl+V to copy a selection inside Universal Slicer, or Ctrl+D to duplicate it immediately. Copies appear to the right with independent model settings and support layouts. Move them into the printable area before exporting. Ctrl+Z undoes the paste.

Lay on face checks both sides of a picked surface, refines slightly tilted triangles against nearby flat faces and seats the lowest vertex. Deviations up to 0.05 mm are tolerated. A deeper obstruction reports its measured depth.

In FDM, **Brace downward points** now looks up the sloping sides for two additional sets of contacts around 2.5 and 5.25 mm above an island start. Run **Grow trees & check** to rescan existing projects. The planner estimates the growing footprint and searches for clear routes. It does not simulate vibration or adhesion.

Choose **Export → FDM → Bambu 3MF** and one or two support wall loops. Open the file as a project in Bambu Studio. Each model is a separate object with its support mesh and raft grouped as a printable part. Only that part requests 0% sparse infill and the selected wall count. Top and bottom shells retain the slicer's settings. Verify the printer, material, layer height, placement and sliced preview. Other importers may ignore per-part settings. The export remembers your format and wall count.


FDM > Supports > Auto > Brace downward points starts enabled. Use Grow trees & check or Build plate trunks to find new contacts around sharp island starts. In shared tree mode, keep Allow cut-away routes enabled. Rebuild trees preserves the current choice of contact points.

The planner checks how rapidly the underside spreads around each sampled start. It tries to place additional tips early and on different sides, using separate feet and the selected contact gap. The estimate near the lowest point is a geometric layer difference. It cannot predict adhesion or vibration. Inspect blocked routes and the layer preview before printing.

## 0.6.40

For nozzles up to 0.30 mm, Reinforce slender supports keeps FDM tree trunks at a nominal diameter of at least 1.2 mm. Tall trunks and angled branches gain extra width where clearance allows. Support walls retain the full trunk, and the contact presets still control the tip and gap.

For an existing project, check Supports > Settings > Reinforce slender supports, then Supports > Auto > Rebuild trees. Inspect the new routes before printing. In tight spaces the wider trunk may prevent a route. Turning reinforcement off allows thinner custom trunk settings.

Examples/0.2 mm trunk test.stl contains four free-standing sample supports for a vibration test. From left to right the nominal contact heights are 10, 25, 40 and 40 mm. The last support has a 10 mm horizontal offset. Slice upright at 100% scale with a 0.2 mm nozzle and 0.10 mm layers, without generating extra supports. This tests the support geometry alone. It does not reproduce the load from a model.

## 0.6.39

In Export STL, select Open folder after export to show the destination once the last STL has been written. This preference starts off and is remembered for future STL exports, including exports in source coordinates. Saving a project leaves the folder closed.

## 0.6.38

In Prepare > Placement, open New pivot or Edit pivot. Click a surface to use Face normal, 3 points or Origin only. Drag the Move arrows or plane handles to position the pivot. Choose Rotate and drag a ring to turn it. Hold Shift for one-tenth speed. The readout shows the change during the current drag. Apply angle adds the entered degrees around the chosen local axis. Save pivot updates the profile without moving the model.

## 0.6.37

In FDM, use Prepare > Placement > Lay on face to select the flat surface that should rest on the plate. Drop to plate keeps the current angle. Both affect the active model. Landing asks before clearing existing FDM supports.

In Supports > Auto, enable Keep current height to place trees without lifting this model. This setting is independent of placement and persists per model. With it off, support placement uses the saved lift. Tree feet and links avoid the seated base. Review blocked contacts, air gaps and first layers before printing.

In Prepare > Mesh tools > Split, use the blue rectangle to cut a complete section. Move and rotate with the handles, scale the two dimensions independently or enter width and height in mm. Middle drag orbits. Fit plane expands the cutting area at the current angle. A cut that stops inside material or fails to separate the parts needs a different position or size. Split applies to both processes.

## 0.6.36

Switch between English and 简体中文 in the top bar. Pivot controls, plane cutting, loose piece separation, FDM thickening, brush feedback and additional mesh diagnostics follow the selected language. Custom pivot names stay as entered.

## 0.6.35

Prepare > Model placement > Pivot controls Move and Rotate for the entire selection. Choose World or Model axes at the selection center, or save named pivots on the active model. Click a face for its normal, or pick the origin, a point toward +X and a third point on the +Y side of the plane. Flip Z if needed. Align Z down rotates the selection and keeps its lowest height. Scale retains its bottom anchor. Profiles travel with the model in the project.

## 0.6.34

## Choose the type before adding supports

In **Supports**, choose **Add**, **Plate**, **Surface**, **Bridge** or **Stick**. Pick Auto, Light, Medium or Heavy in the right sidebar. In FDM, **Add tree tip** shares the Add choice. The project remembers the choice for each model, tool and process. Switch types between clicks or before applying the current painted area. Existing placements keep their assigned types. Routing can still update shared trunks when adding a branch.

Auto follows the normal tool sizing rules. Named FDM presets use the saved tip diameter and gap in layers. On two-ended connectors the upper model contact takes the air gap. Connections to other supports keep full joins. Named Resin presets use the stored shaft and contact sizes or two-ended dimensions. Choose **Done** or Esc to finish placement. Edit the model-wide FDM default separately in Auto.


## Splitting models and inspecting triangles

In **Prepare > Mesh tools > Split**, choose the active model and one of the following operations.

- **Cut with a plane** previews the two sides in purple and green. Pick X, Y or Z in plate coordinates. Drag the slider or enter a distance from the lower bound of the model on that axis. The readout shows the resulting plate coordinate. Rotate the model in Prepare first for a different cutting angle.
- Leave **Seal cut faces** checked to close the new openings. If an existing defect prevents a solid cut, the tool tries to cap only closed outlines along the plane. Inspect the original defects after accepting this option. An ambiguous outline blocks the sealed cut. Unchecking the box intentionally leaves the new boundaries open.
- **Preview loose pieces** separates disconnected triangle groups, even on open surfaces. Increase **Minimum span** to keep very small fragments with the largest piece. No fragments are deleted. Faces meeting at a shared vertex stay together.

New pieces remain aligned in the original position. Choose a piece in **Models** and move it independently. Splitting clears support layouts, rafts and island records for the active model in both processes. Use **Ctrl+Z** to restore the original. For models thickened only in FDM, each process keeps its own surface and receives the same cut in source coordinates. Loose separation requires corresponding components in both versions.

The grid button beside **X-ray** toggles the triangle wireframe. Use it over the shaded surface or combine it with X-ray. It also follows the layer cut and appears in the split preview. It does not alter the exported mesh.


## Reading an FDM cross section

Choose **Layer preview** and zoom in on a trunk. **Loops** shows estimated lines across the model and supports. Use the square view button beside it to look straight at the layer, including from below with **Bottom up**. The preview remembers whether Loops is enabled.

Each band is approximately one nozzle diameter wide. Count bands from the edge toward the center. A partial center band may become gap fill. The drawing shows how much space is available. Actual paths depend on line width, wall count, infill and gap filling in the print slicer. The overlay does not change exported geometry or island detection.

Selected posts, tree branches and their handles follow the depth and layer cut. Turn on **X-ray** to see through the model. Dragging a box or lasso still selects through geometry.


## FDM trunk reinforcement

Under **Supports > Settings > Tree routing**, **Reinforce slender supports** starts enabled. Use **Rebuild trees** on an existing FDM layout or regenerate with **Grow trees & check**. Older layouts may show a rebuild warning. The saved geometry stays in place until regenerated. Turn off reinforcement and rebuild to use the previous sizing rules.

The generator widens the lower part of tall trunks and tapers long angled branches. It considers the length carried above a fork, lateral travel per layer and nozzle size. A tight clearance can reduce or prevent widening. The reinforcement pass keeps the tip and air gap settings. A new route search can change which branches share a trunk. Check thin connections, removal paths and material use in your slicer. Separate manual posts and Resin supports do not use this option.

See **Trunk-tests-0.6.31.md** and the two comparison STLs in Examples.


In Prepare, right-click a selected model on the plate or in the model list to set or clear the color of the whole selection. Undo restores the previous colors in one step. Right-clicking outside the selection targets only that model.

Brush + and Erase show the radius in millimeters and a zoom-scaled outline. The brush follows connected mesh edges, so fewer vertices may be reached on curved or coarse surfaces.

## Reinforce thin FDM features

1. Choose **FDM** and set the print size, orientation, nozzle and layer height. In **Prepare > Mesh tools > Thicken**, choose **Scan thin areas**. Start with twice the nozzle diameter and a minimum span of three layers.
2. Inspect orange candidates. Use **Pick** on the model or choose an area, **Focus** and **Add area**. Only green areas are selected. Use **Brush +** to include a missed tip or trace a connection. **Grow by brush radius** extends the selection along the surface. Trim with **Erase**.
3. Start with 0.15 mm outward per side. Hide marks and toggle **Compare original** to inspect the shape. The amount limits outward motion. It does not guarantee a final wall thickness. Check any limited vertices and clearances.
4. Choose **Apply to FDM**. Review supports, rebuild stale trees and inspect the sliced layers. Use **Save As** to keep a backward-compatible original. Projects with separate surfaces require 0.6.29 or newer.

Resin retains the pre-thickening geometry. Later mesh edits affect the current process on that part. Scaling and splitting affect both surfaces. Replacing the model resets both. Other models continue sharing geometry until thickened.


### Selection contrast in Prepare

Selected models stay bright lavender. Unselected models, their supports and rafts appear in dark gray. Shift-click or box-select to highlight more than one model. The contrast also applies in X-ray mode and leaves the saved geometry and exports unchanged.

### Model colors

Right-click a model in Prepare or its name in the model list to assign a color. Use **No color** to clear it. Each assignment applies to the clicked model only, even in a group. Swatches appear at the right of the model rows. Save the project to keep marks across Resin and FDM. A mark is a visual reminder and does not affect STL color, supports or toolpaths.

### Project process

Use **Resin** or **FDM** beside **Save as** to switch the whole plate. New models follow the current process. The first switch copies each model's pose and starts an empty support layout. Switching back restores its previous orientation, supports and settings. Undo reverses the whole switch in one step. Older projects with mixed modes keep their layouts until you choose a process.

### FDM preset editor

Open **Supports > Settings > FDM support presets**. Edit Light, Medium and Heavy contact diameters and signed gaps independently. The mm readout uses the current layer height. Editing these six fields leaves the applied model values and existing contacts alone. The project stores each model's presets. **Prepare > Printer > Save as default** includes them for future models.

To use a preset, choose it on **Auto** for the model or right-click selected contacts and choose a type. Existing overrides keep their assigned dimensions until reassigned. The applied diameter in Tree routing and the current numeric settings in Auto still modify live supports.

### FDM support types

Choose **Light**, **Medium** or **Heavy** under **Support type**. With a 0.40 mm nozzle, the starting diameters are 0.30, 0.60 and 0.80 mm. Medium is the default. Light and Medium leave one layer of clearance. Heavy meets the surface at zero gap. Changing the nozzle resets type widths, so set the nozzle first. Edit the diameter and gap for each type. **Save as default** remembers the types for new models. Existing projects keep their saved dimensions.

Right-click a branch and choose Light (cyan), Medium (green) or Heavy (purple). On a shared trunk the nearest contact is selected. Shift-click, Ctrl-click, box or lasso to group tips. Use **Selected tips** for a group. Color marks the contact section. Shared trunks keep their original size. The settings for individual contacts stay pinned when changing model defaults. Choose **Use model default** to follow model changes again. Check sub-nozzle tips in your slicer before printing. Layer rounding can place different gaps on the same printed layer.

### Editing after decimation

Try **Delete geometry** or **Drain holes** directly. The tools try seam repair and can work around separate damage. A successful cut may leave unrelated openings. Hollowing requires a closed result after repair.

Use **Prepare > Mesh tools > Clean up > Make manifold** for a combined preview. This can remove loose pieces smaller than 1 mm, mend cracks, retriangulate missing patches, discard dangling sheets and optionally join overlapping solids. **Merge overlapping solids** starts off to preserve the original triangles. Enable it to boolean-union intersecting positive shells. A closed surface can still contain overlapping parts or self-intersections. Set **Remove loose below** to zero to keep separate parts. Review the preview before applying. **Loose pieces only** skips the solid check.

Hollow and Drain holes also have **Automatic repair** controls. **Max opening** uses the bounding box diagonal of each opening, initially 2 mm. **Weld distance** starts at 0.02 mm. Set either to zero to skip that step. Check vents and fine details before applying. Increase limits only when necessary. If repair cannot close the surface, hollowing stops. Local drains may still work away from open areas.

### Printer defaults across launches

In **Prepare → Printer**, choosing a printer or editing a custom size saves it automatically. **Save as default** also saves layer height and, for FDM, nozzle diameter and contact gap. The last process you save starts the next session. Resin and FDM keep independent defaults in the Windows user data folder, shared across releases starting with 0.6.22.

New STL and OBJ jobs use the defaults for the active process. Opening a .uslice project keeps its own settings. To reuse a printer from an older project, open it and click **Save as default**. Support layouts, mesh edits and per-model adjustments remain in the project.

### Copy support settings between models

Right-click a numeric support setting such as **Contact gap**. Choose **Copy to others** to apply just that setting to all other models on the plate. One **Ctrl+Z** undoes the batch.

For individual models choose **Copy value**. Right-click a model in the model picker, the Prepare list or the Prepare viewport. The paste button shows the process, setting and copied value. Paste again on other models as needed. Dragging with the right mouse button still pans.

The setting goes to the matching Resin or FDM profile, creating it if missing. Each model keeps its current process. Contact gap copies the signed layer count. Tip padding copies millimetres, rounded to each target’s layers. Existing tree tips adjust where possible. If a tree needs rebuilding, use **Rebuild trees**. Changing the tiny-island threshold clears that model’s scan. Run **Check islands** again.

This works for numeric process, support, tree, raft, brush, overhang and island settings. Placement coordinates, mesh operations, shared printer dimensions and edits to a single post or joint stay local.

### Export selected models

Choose the active model or select several models in **Prepare**. Open **Export STL** and choose **Selected models** or **All models**. The first export defaults to the selection and the app remembers the scope you use. Check the listed names and profile before exporting. Only models with that profile are included.

One model opens a file picker. Several models can be saved per model or combined. The export retains plate positions, supports and rafts for the included models. **Separate supports and rafts** still works. File numbers refer to the original plate order. **Save** and **Save as…** keep the entire project.

### Delete geometry from an island

Select a row in **Islands** and choose **Delete geometry…**. Orbit and zoom to inspect the orange geometry before applying. The app can remove a detached piece up to 3 mm across, while preserving the largest component. For an attached detail it can trim the first unsupported layer within a 2 mm by 2 mm box including margin. The cut may leave an island on the next layer. Larger cuts and cuts that split the model are refused.

Both profiles share the edited mesh until FDM thickening separates them. Applying the edit checks islands again. Inspect existing supports and rebuild stale trees. **Ctrl+Z** restores the previous mesh. **Mark solved** still dismisses a marker without editing geometry.

### Project files and exports

**Save** (Ctrl+S) updates the open .uslice project. New projects prompt for a filename. **Save as…** (Ctrl+Shift+S) makes the selected file the active project. Opening an STL or OBJ starts a new project.

**Replace existing STL files** starts checked. Clear it to preserve existing files and add numbers to new copies. The choice is remembered, including for source-coordinate exports. Paired model and support files share the same number.

### Place several models together

In **Prepare**, click a part or drag a box around several parts. **B** activates Box so you can start a selection over a handle. The box includes parts behind the front row. **Shift** adds to a box selection and **Ctrl** subtracts. **Ctrl+A** selects the plate. Click a single part or press **Esc** to keep only the active model.

Use **G** to move, **R** to rotate or **S** to scale uniformly. Drag a handle or enter a percentage in Placement. Rotation uses the group center. Scaling uses the bottom center, with the distance between parts changing in proportion. The exact placement fields use the active part as the reference. **Delete** removes selected parts with their supports. **Ctrl+Z** restores the previous layout, including after deleting the last model.

Moving carries supports and rafts along. Raising a part keeps its feet on the plate. Tilting FDM trees can require rerouting. Check for collisions after a rotation. Scaling changes the model in both processes, so the app asks before clearing existing supports, rafts and island records for the selection in both profiles. Support editing and mesh operations other than scale still target the active model.

The viewport keeps every triangle visible while you move or rotate a model. Parts share identical vertex positions within each display mesh. Analysis and export still use the original resolution. Choose **Export STL → Combined plate** to export all models with the chosen process profile, including models outside the current selection.

### Automatic FDM support walls

Choose **FDM → Supports → Plate + trees → Grow trees & check**. The slicer looks for low contacts, reinforces tall trunks and connects nearby trunks with thin vertical walls. It keeps the nozzle, layer height, contact size and gap you set. A positive gap disables extra low contacts. Choose **Plate only** for independent plate routes.

Existing projects open with their saved geometry. Use **Rebuild trees** to update the structure while keeping your tip locations. Use **Grow trees & check** for fresh automatic placement, including extra low contacts. Rebuild after changing **Support walls**. Switch it off if the walls would make removal difficult. **Connect feet** controls the separate low strips at bed level.

**Check sliced paths** runs locally if Bambu Studio is installed in Program Files. Use a 0.4 mm nozzle, a layer height of 0.08 or 0.10 mm and a zero or negative contact gap. This test checks toolpaths with a reference profile. Review the proposed extra contacts, disconnected starts and retractions before applying. Inspect the final slice on your printer profile and allow room to cut the connecting walls before removal.

### Choose a support before placing it

In Resin, click **Add**, **Plate**, **Surface**, **Bridge** or **Stick** on the left. Pick **Auto**, **Light**, **Medium** or **Heavy** in the right panel before clicking or painting. Each model remembers a separate choice for each tool. Auto keeps the adaptive routing rules. A fixed type uses the current resin library for both the shaft and the contacts. Blocked routes can be skipped. Choosing another type leaves placed supports alone. Exit with **Done**, **Select** or **Esc**.

In **Surface**, change the type while paint is still on the model to size the whole pending stroke. **Bridge** and **Stick** share the two-ended preset sizes. You can also enter 0.10 mm for the center and both tips independently of automatic bridge and trunk limits. Lowering the center below the tips narrows them to fit. Inspect thin connectors before printing. FDM keeps its tree, nozzle and layer constraints.

在光固化模式下，选择添加、平台、表面、桥接或直杆后，可在右侧预设自动、轻型、中型或重型。每个模型的各工具单独记忆类型。切换类型不会改变已放置的支撑。手动桥接与直杆的中间直径和两端接触直径都可以设为 0.10 mm。极细支撑请先试印。

Extract the full ZIP and open **Universal Slicer.exe**. The Windows release includes live and offline tools in the Agent folder. Save a separate copy of your project when comparing layouts.

## View and placement

Version 0.6.13 fixes the stale mesh orientation in layer previews after placement. Both the quick hollowing estimate and measured chamber view use the current model pose. Existing projects open directly without a conversion.

Opening a project or replacing the startup example with a fresh drop frames the scene. Changing tools, adding models, moving parts, opening the hollow layer preview, and undoing edits keep the camera where you left it. Press **F** to fit the current view or use **Prepare → Printer → View plate** to see the whole bed. **Below**, **Bottom up**, and explicit focus commands still move the camera.

During placement, planar moves reuse your supports. Lifting or tilting shows a lightweight preview of the changing stems. Releasing the gizmo restores full geometry and runs clearance checks. FDM tilts can still take time to reroute. The saved project and export use the full geometry.

## Check resin pull forces

1. Choose one resin model. Under **Supports → Auto**, click **Preview pull forces** or open **Review → Pull** and choose **Analyze**. A model with no posts gives force estimates only. The quick scan skips layers. Select **All layers** for a denser check after any edits. The quick view offers a shortcut when a tip reaches 80% of its assumed limit or when it encounters missing anchors, unmatched contacts or open contours.
2. Compare **Peak pull** and **Top tip load**. They can happen at different heights. A tip at 1× carries the assumed pull-off strength. If **Total tip load** exceeds 1×, a connected portion of the model is pulling harder than all of its current anchors can hold together. Click that warning to locate the layer. Compare a new angle, additional anchors or a drained shell. Click the graph, drag the slider or jump to a layer to inspect the cut. Purple through yellow shows increasing liquid and film pressure. Supports appear aqua. The inset marks the original worst layer. Numbered tips locate the actual contacts in 3D.
3. Use **Compare angles with fresh supports** for up to four fresh resin layouts. It compares the current angle with other poses using the selected release scenario, checking islands, total capacity, contact area and clearances alongside load. For other scenarios, a second sampled high-load check compares the proposed angle with the original. An angle that introduces a new high-load overload is skipped. Other increases in high-load risk are shown in a warning before you apply the layout. It only replaces supports and clears solved markers after you accept. Inspect the resulting plate and vents. Cancel preserves your layout.
4. **Preview reinforcement** tests extra posts and small changes on eligible automatic tips. It reports the area you give up for load relief before you apply. It requires standard Smart contacts in Auto or Base, valid supports, a high predicted load, and closed sampled contours. It skips hand-placed tips. Undo with Ctrl+Z. **Peel reinforcement (beta)** lets a new Auto run use the reference scenario. It is opt-in. Leave it off if you prefer the original automatic generator.
5. For a high broad peak, compare angles first. For a single overloaded tip, look for a neighbouring hidden underside. If a broad cross-section persists over many layers, compare a hollow copy with early vents and drainage for each chamber. Recheck islands and access for removing internal supports. Hollowing also changes FDM geometry if the part still shares one mesh. Save a separate copy first.

These are estimates for one part. The four scenarios vary assumed viscosity, release area, motion and material strength. They do not read the printer, simulate the complete plate or predict a success probability. A tip below 1× can still fail due to missing anchors, film behavior, layer adhesion or poor exposure. Review the high-load case separately and check islands, supports, drains and base adhesion before printing. Nominal contact area is a rough guide to mark size. It cannot measure finish or removal force.

To revert, close this copy and run your previous folder. Keep originals of saved projects.

## Layer preview and hollow models

Preparing, replacing and inspecting a model keeps the current workspace open. Use the bottom slider, layer arrows and **Bottom up** in any workspace. In **Prepare**, clicking a support selects its model. Choose **Supports** to edit the support itself.

Under **Prepare → Mesh tools → Hollow → View all chambers**, click a purple chamber, then choose **Lasso**. Release each loop to mark the chamber surface in red. Draw more loops, middle-drag to orbit, or press **Ctrl+Z** to undo. **Esc** exits the tool. **Clear marks** removes all loops. The mark projects through the selected chamber along the direction you drew it. In **Cutaway** it stops at the section and affects only the region below. Gold shows the wall, purple shows empty space and pink shows filled chambers.

**Back to layers** preserves the marks for inspection. **Apply mesh** cuts all marks together, fills the smaller pockets they disconnect, and keeps the largest connected void in each edited chamber. The red preview covers the directly marked areas. The final pocket volumes are calculated on Apply. Changing wall thickness or grid precision resets chamber edits.

Under **Prepare → Mesh tools → Drain holes**, select **Pick hole locations**. The solid exterior shows a live footprint at each proposed opening. Click another face to add a hole. Click a marker or its numbered row to change only that hole’s diameter and depth. The selected rim turns gold. Drag the marker along the model to move it. Drop it off the model or press **Esc** during a drag to restore its position. Choose **New hole** to change defaults for further placements.

Press **Delete** to remove the selected hole, use a row’s trash button to remove that hole, or use **Clear all**. While placing holes, **Ctrl+Z** and **Ctrl+Y** undo and redo marker edits. **Cancel** discards the pending batch.

**X-ray** is off by default. Turn it on to inspect the gold cutter against the lavender shell and cyan chamber. A white ring marks the entrance. A green end indicates a clear path and a red end needs review. **Depth 0** samples the center and two rings around the bore automatically. A positive depth measures inward from the entrance. Thin pockets, a nearby wall or an unlabelled interior can make the reading uncertain. On a solid part the cutter can go through the entire part.

**Preview holes** opens the actual cut mesh in **Outside** view with the cutter hidden. Switch to **Inside**, **Cross section** or **X-ray** to check the wall. Choose a numbered hole and **Edit holes** to return to that marker. Check the warnings and sealed chamber count before **Apply mesh**. Both processes share mesh changes until FDM thickening separates them.

Resin checks allow internal supports to overlap the inside wall when both ends attach inside the same model. The exterior, drain bores, other models, detached contacts and sealed chamber warnings still count. Save a project to retain wall labels through drilling. Closed inner surfaces can also be recognized on imported meshes. Old or imported models with open drains and no wall labels may still show a warning when the two sides cannot be distinguished. FDM checks are unchanged.

准备和网格编辑不会自动切换到支撑页面。各页面均可拖动底部滑块查看层截面。在准备页面单击支撑可选中对应模型。

抽壳预览中选中紫色空腔，点击「套索」。松开鼠标立即显示红色标记，可连续圈选、中键旋转、Ctrl+Z 撤销。Esc 退出套索。「清空标记」可移除所有圈选。套索沿视线贯穿选中的空腔，剖面模式下仅作用于截面下方。金色为实体壁，紫色为空腔，粉色为已填实区域。红色只显示直接圈选的范围。返回逐层预览时保留标记。点击「应用网格」后统一计算并填实圈内和被切断的小腔，保留各空腔最大的连通部分。修改壁厚或精度会重置空腔编辑。

「准备 → 网格工具 → 排液孔 → 点选孔位」默认显示不透明外壁及孔位轮廓。单击表面添加孔位。单击孔位或列表中的编号即可单独修改孔径和深度。选中的孔位有金色轮廓，可沿表面拖动。拖动时按 Esc 或在模型外松开即可还原。选择「新孔」可以调整后续孔位的默认尺寸。按 Delete 删除选中的孔，或点击对应行的垃圾桶图标。Ctrl+Z 和 Ctrl+Y 可以撤销和重做移动、修改、删除及清空操作。「取消」会放弃本批孔位。

「透视」默认关闭。打开后，淡紫色为外壁，青色为内壁，金色圆柱为钻孔范围。白环为入口，绿色末端表示预计打通，红色末端表示需要检查。深度为 0 时沿中心与两圈采样自动估算。「预览打孔」默认展示实际开孔后的外侧视图并隐藏钻孔柱。可切换至内侧、纵剖面或透视视图。选择编号并点击「编辑孔位」即可返回修改。应用前请检查封闭空腔数量。实心件可能被贯穿，窄缝和未知内壁可能影响判断。

树脂模式允许两端均在模型内部的支撑与内壁相交。外壁、排液孔、其他模型、脱离触点和封闭空腔仍会触发相应检查。建议保存工程以保留内壁标记。已开孔但没有内壁标记的旧模型仍可能出现警告。FDM 检查不变。

## Tool guide and quick access

Hover over a left toolbar button for an animated example. **F1** or **?** opens all eleven demonstrations, shortcuts and **Use tool**. Click the arrow beside a model name to switch models. In **Prepare**, left-click a model to select it. In **Supports**, left-click a post for its properties. Shift-click or Ctrl-click to group resin posts. Right-click a post for the strength menu. Press Esc to deselect.

### Select a region of supports

Choose **Box (R)** or **Lasso (Q)** on the left. Drag across any part of a support. The outline selects through the model and other supports, including fully obscured ones. With **Select (V)**, dragging from empty space also draws a box. Keep using the middle mouse button to orbit. **Shift** adds to the group and **Ctrl** subtracts. **Esc** cancels a stroke. Press **V** to return to joint editing.

Selected supports turn gold. The active model, current layer cut, and visibility settings limit what you can select. Turn on **X-ray** to see through the model. Right-click the selection or edit it in the sidebar. Resin presets leave sticks alone, with separate fields for stick diameter and contacts. For FDM trees, crossing a branch selects the contacts above it. Crossing a shared trunk selects all its contacts. Aim above the fork for just one tip. A click with Select, Box or Lasso targets only the nearest visible contact or post. Drag a box or lasso to select through. Shared trunks are rerouted as needed. **Delete** removes the group and dependent connectors. **Ctrl+Z** undoes a group edit in one step.

在支撑页面选择矩形框选 (R) 或套索 (Q)，左键拖动选中当前模型的可见支撑。选择工具 (V) 也可从空白处拖出矩形。按住 Shift 加选，Ctrl 减选，Esc 取消绘制。启用透视可选中模型背后的支撑。选中的支撑显示为金色。通过右键菜单或侧栏批量修改。树脂支撑强度不影响直杆，直杆尺寸可单独设置。FDM 树状支撑请圈选触点，可一起调整偏移或删除。Ctrl+Z 可一次撤销整组编辑。

### Workspace controls

- **Supports → Auto** keeps the process, layer height, FDM contact gap, routing and auto support together. Expand the line below the layer settings for lift, nozzle and presets. Use **Settings** for trunk dimensions, bridge minimum, clearance, contact sizes and tree settings. **Raft** holds the base controls.
- **Supports → Raft → Apply easy-release raft** sets the new resin profile on an older model. The Fanatic reference section has a 1 mm deck, 1 mm raised rim, 2 mm outward flare and 1 mm flat lip. The default margin around the fitted feet is 0.6 mm. The cross-section follows the settings. Shape and automatic fitting remain independent. FDM retains its elephant foot.
- **Supports → Overhangs** traces the orange areas of the active part. Lower the angle to include more slopes. Drag the minimum patch area, rim spacing, interior spacing or angle to see live placement. **Preview overhangs** shows gold diamonds on the rim and lavender dots inside. **Add supports** keeps existing tips and skips blocked paths. Check the resulting coverage. Increase spacing if the preview exceeds 600 contacts.
- **Review** separates print warnings, island management and support repairs. The floating island checklist remains available in the viewport.

## Mesh tools

**Prepare → Mesh tools** works on the active model. The source mesh is shared between resin and FDM. Save a project copy before editing. Review the result before applying. Ctrl+Z undoes an applied change.

- **Scale** changes uniform size by percentage or target height. It keeps the bottom height and footprint center for each orientation. Confirming removes this part’s supports, rafts and island records in both profiles. Replace uses the stored scale on a revision in the original coordinates. Export in source coordinates reverses this scale.
- **Decimate → Preprocess & preview** builds a reusable index from the current triangles. Drag **Keep triangles** to set the percentage remaining. **Original** compares the same view, **Wireframe** shows triangle distribution. The count is a target because open edges and hard-to-reduce geometry may limit simplification. Wait for the count to settle before **Apply mesh**. This uses the visible triangles directly. No voxel rebuild is required. Review small details and support contacts after reducing.
- **Clean up** finds small detached pieces and duplicate faces. **Rebuild solid** resamples the exterior, filling enclosed spaces. Preview and Apply use the same grid and triangle data. A 0.05 mm step is supported on miniatures. Dense reconstructions may take time and memory. If one exceeds the processing limit, choose a larger step. Rebuilding may soften features smaller than a cell.
- **Hollow → Preview on layers** draws an immediate estimate, then measures connected cavities in 3D. Gold shows wall, purple shows hollow space, and coral shows cavities to fill. Drag **Fill cavities below** in mm³ after measurement. **Find filled** jumps to a layer through each filled cavity. Hollowing uses a separate interior grid and reports the effective spacing when it needs a coarser grid.
- **View all chambers** shows the proposed cavities without the outer shell. Click a chamber and press Delete to fill it, or use **Restore** to keep it hollow. Double-click a list entry to focus. **Keep largest** fills the others. **Use cutoff** removes manual overrides. **Cutaway** shows the cross-section and **Back to layers** keeps your choices. Wall or grid changes reset overrides. **Apply mesh** commits the selected chambers.

- **Drain holes** lets you set diameter and depth before each click. Auto depth follows the inward normal through the first wall. On a solid region it can cut through the whole part. Inspect the preview and add openings for sealed cavities. A sealed count of zero does not establish good drainage. Sealed warnings apply to cavities measured by the mesh tools. Check supports again after a mesh edit.

The Windows build includes Manifold 3D and meshoptimizer for local mesh operations. See LICENSE-manifold-3d.txt and LICENSE-meshoptimizer.txt.

**减面** 在准备 → 网格工具中点击减面，选择预处理并预览。拖动保留比例可实时查看面数和形状。切换原始或线框进行比较。无需先重建实体。重建预览与应用使用同一精度，若超出处理上限请手动调大网格步长。

**空腔** 金色表示实体壁，紫色表示空腔，珊瑚色表示将要填实的部分。待测量完成后拖动体积阈值，点击定位填充。查看全部空腔时，选中空腔按 Delete 填实，或点击恢复。手动选择优先，按阈值重置可取消手动选择。

**支撑设置** 在支撑 → 设置 → 支撑类型中编辑全局轻型、中型及重型参数。右键或在侧栏调整选中支撑的直径和接触深度。悬垂补强可拖动数值实时查看。旧工程在支撑 → 底筏中可应用易拆底筏参数。

**工具演示** 鼠标悬停在左侧工具上即可查看动画。按 F1 查看全部演示和快捷键。左键选择支撑，右键调整强度。支撑页分为自动、悬垂、设置和底筏。悬垂补强保留已有触点，金色菱形表示边缘，淡紫色圆点表示内部。

**准备 → 网格工具** 可缩放、清理、抽壳或打孔。抽壳的逐层预览用金色标记实体壁，紫色标记空腔。二维预览不修改模型，实际腔体积、斜面及顶面由三维计算确定。网格由树脂与 FDM 共用，确认缩放会清除此模型两种工艺的支撑和底筏。重建实体会填充封闭腔，可能损失细节。打孔后请检查排液路径和支撑。

## Print check

Open **Review → Check this model** for either resin or FDM. Automatic support and island scans run the checks too. Click a support number to inspect it in X-ray, or jump to a flagged layer. Export lists the warnings for each checked model and identifies unchecked layouts. A changed layout needs a new scan. Checks operate on editable supports in .uslice projects. An STL with supports already baked into the mesh lacks independent contact records.

With factory presets, **Character** targets light contact ends up to 0.20 mm with a 0.80 mm shoulder and roughly 2 mm reach where possible. **Base** distributes 0.30–0.40 mm anchors on broad low areas. **Auto** uses about 600 mm² peak section or 14 cm³ estimated volume as the threshold for Base. Set a specific type to override this estimate. These choices are available with Smart resin supports on. Use **Refit existing supports** to adapt an old project. This changes eligible manual and painted supports too. The model contact positions stay fixed. Ctrl+Z undoes the operation. Checked manual overrides and difficult slots can retain their previous dimensions.

**Trunk clearance** defaults to 0.35 mm. A support can be free of geometric collisions yet close enough to fuse during printing. The planner tries to leave room first and accepts tighter paths when necessary. Short sticks and contact cones are excluded from this extra body margin. Zero turns off the proximity check. Intersections remain separate. If the raft and posts stay on the plate while the model separates, inspect the early anchors and peak section. If the whole raft releases, inspect first-layer contact and printer settings.

FDM checks include layer starts, small bed contact, gap or overlap, stale trees and layer height relative to nozzle diameter. A negative gap can be useful for a specific slicer. Verify the final toolpaths. These are geometric warnings and estimates. They cannot guarantee a print.

**Live MCP** works on the selected model and process, including unsaved projects. Enable **MCP** in the top bar and copy the command and single argument into the local server fields of LM Studio. Finish with **Done**. Start with **inspect_supports**. Inspect the original and proposed geometry before you accept or reject. Ctrl+Z undoes an accepted batch. See [setup, Qwen example and offline mode](Agent/Agent.md).

**打印检查** 在复查页检查当前模型。点编号检查支撑，点层号查看截面。角色模式优先使用直径不超过 0.20 mm 的轻型接触，底座模式在宽阔低处加入 0.30–0.40 mm 锚点。支柱与模型默认预留 0.35 mm，可自行调整。旧工程可重新适配现有支撑，手动和笔刷支撑也会调整，按 Ctrl+Z 可撤销。检查只估算几何风险。实际打印还需确认曝光、材料、剥离力及最终切片。离线智能体接口见 Agent 文件夹。

## Resin in three steps

1. In **Prepare**, select one part. For a fixed angle, go straight to **Supports**. **Compare resin angles** generates fresh supports for up to four angles within the tilt limit, including the current orientation. Its before and after counts both come from new layouts. Applying replaces the active resin supports, including hand edits, and clears solved markers for that part. Cancel keeps the current work. Check plate space after rotating.
2. In **Supports**, choose **Resin** and **Mixed**. Leave **Smart resin supports** on and click **Auto support & check**. Auto keeps the orientation and manual posts, sets the minimum lift when needed, and replaces automatic posts. A second pass tries short routes to a clear trunk, nearby support or lower surface. A local bridge may be the best route inside a hollow shell. **Plate only** still asks for independent feet. Turn off smart supports before the next run to use the original sizing and routing.
3. Open **Islands** to inspect remaining areas. Inspect the sliced support and the underside at high zoom. Use **Try sticks on remaining islands** or place one manually. Use **Review** for orange warnings. Look inside hollow parts for trapped supports. Check the exported STL in the printer slicer. Raster pitch and broken outlines can change the visible count.

### Support types and individual sizes

Open **Supports → Settings → Support types · Edit defaults**. The same menu is available in the sidebar and on right-click. Save Light, Medium and Heavy trunk, taper base, contact, bridge and bridge tip diameters for all models on this computer. The factory values are below. Changes guide future operations. Existing geometry stays put until you apply a type or resize a selection. Smart mode adapts targets to clearance, minimums and load. Character contacts use the Light target independently of trunk load.

Select one or more posts and drag the diameter or contact depth in either menu. A dash means mixed values. Changing one field leaves the others alone. Bridge and stick tip edits affect both ends that touch the model. Bracing and fitted rafts recalculate as needed.

In **Resin → Supports → Select**, Shift-click or Ctrl-click to toggle individual supports. Right-click a selected shaft to change the group together. Click a color count or **Select all Light / Medium / Heavy** to select matching posts on this model. **Select all bridges** restricts the selection to two-ended bridges. Sticks keep their independent controls. Ctrl+Z undoes the group edit.

| Type | Trunk Ø | Bridge Ø | Optional contact Ø |
| --- | --- | --- | --- |
| Light · cyan | 0.80 mm | 0.30 mm | 0.20 mm |
| Medium · green | 0.95 mm | 0.45 mm | 0.30 mm |
| Heavy · violet | 1.25 mm | 0.60 mm | 0.40 mm |

By default a type assignment sets the shaft and preserves contact positions and sizes. Enable **Match type contacts** to apply the preset contact and taper base too. Bridges use their own preset tip diameter. Manual changes survive Auto. Yellow indicates selection and orange flags geometry conflicts. Assigned colors reflect the requested class or automatic load estimate. Ungraded shafts follow the nearest preset by actual width. Check the actual diameter in the selected support panel.

**Auto bridge minimum Ø** starts at 0.25 mm and can go down to 0.10 mm. It is independent of **Minimum trunk Ø** (0.40 mm). Lower it and right-click a bridge → **Select all bridges → Use bridge minimum** to resize the existing bridges in one step. Inspect longer spans before printing. Check the tips as a scaled contact can set a higher minimum. New auto routes try narrowing the shaft in a tight gap, keep an allowance for long spans, and check both elbows against the mesh. Older saved bridge widths are retained on load. If you want new miniature defaults in a project with an older profile, set **Trunk diameter** to 0.80 mm and **Contact diameter** to 0.20 mm before regenerating.

The planner samples local underside area, material above the contact, peak cross section, height and branch load. Color reflects trunk load. Contact style controls the end diameter independently. Narrow details, small sticks, clearance and trunk loads can change actual sizes. The minimum trunk setting covers shafts. Short rescue sticks can be as thin as 0.20 mm. An automatic tree may search out to 2.1 times the normal join range around obstacles. Review tall or heavily loaded parts with bracing enabled. These estimates do not measure resin strength or peel force.

### 树脂打印

完整解压后运行 **Universal Slicer.exe**，保留旧版和原工程。先在准备页选中一个模型。若要保持当前角度，在支撑页选择树脂、混合模式，勾选 **智能树脂支撑**，再点击 **自动支撑并检测**。系统会保留手动支撑，优先寻找共用主干，空心内部允许使用局部桥接。仅落地模式仍保留独立底脚。关闭智能选项后，下次自动支撑使用原有的尺寸和路径策略。

**按强度着色** 会用青色、绿色、紫色显示轻型、中型、重型自动支撑。橙色表示几何警告。颜色表示支柱负载，接触端直径由接触类型单独控制。救援用的短双头支撑最细可达 0.20 毫米。分级基于几何估算，不能保证实物强度。

可选的 **比较树脂打印角度** 会在允许的倾角内测试最多四种新布局。应用时会替换该模型的全部树脂支撑，包括手动支撑，并清除手动解决的孤岛标记。取消则保留原布局。应用后检查平台空间、空心内部、剩余孤岛和橙色警告。导出后请在打印机切片软件中再次检查。

## Existing project tools

This Windows build opens older projects. Save a separate copy if you plan to use an earlier version. The 0.6.2 application cannot interpret every new support shape, particularly connecting walls.

### Bridge and Stick

Press **B** for a bridge with elbows or **T** for a straight stick. Pick two points in either order, including on an existing support or the focused island. Change layers between picks if needed. Use the Bridge and Stick buttons in the preview to compare the shapes at the same points.

- Click **A** or **B** in the preview to replace that point. Drag the diameter field or use **Ctrl + wheel** over the view. Each tool remembers its own width while you switch. In Resin, choose **Auto** above the endpoints to reset custom dimensions. In FDM, set **Trunk Ø** to zero to restore automatic bridge sizing.
- Press **Enter** to create or **Esc** to cancel. An orange intersection or tilt warning can be accepted with **Create anyway**. Review the result before exporting. Missing anchors and insufficient height still require a new pick.
- Drag either green endpoint to move it. On a bridge the adjacent elbow follows the point. When the gap narrows, the elbows can move closer to their contacts.
- To have the app find a lower anchor for you, use **Auto bridge (Shift + B)** and click one model face.

**简体中文**　按 **B** 手动桥接，按 **T** 放置直线双头支撑。可在模型、已有支撑或孤岛上选取两个端点，中途可切换图层。切换桥接和双头支撑会保留两端位置，并分别记住预览直径。点击 A 或 B 重新选点，拖动直径数值或用 Ctrl + 滚轮调节粗细。主干直径设为零可恢复自动计算。回车创建，Esc 取消。橙色警告可选择继续创建，导出前请检查。创建后拖动绿色端点，桥接弯头会跟随端点。按 **Shift + B** 可点击一个面自动寻找下方落点。

### A first FDM test

1. Select a model and open **Supports → FDM**. New FDM profiles start at 0.10 mm layers and a 0.6 mm contact for a 0.4 mm nozzle. You can choose 0.08 mm. Existing settings stay in the project. The initial Medium gap is one layer. Use **−1 Embed** to test one layer of overlap. This can reduce gaps after slicing and can make a tip harder to remove.
2. Select **Plate + trees** and **Grow trees & check**. The tool samples several grid offsets, keeps printable shoulders close to their tips and tries short ribs for gaps. A rib may touch the edge of an angled surface. Inspect those contacts before printing. **Plate only** disables the extra ribs and walls.
3. **Support walls** joins nearby trunks to reduce travel. The normal reach is 5 mm. The slicer can span up to 7 mm between tall trunks with enough clear space. Leave room to cut the walls before removing supports.
4. If many islands remain, **Compare FDM poses** tests other print directions. With fewer than ten markers it is under **Tree settings**. Applying the recommendation changes the active pose and replaces that model’s FDM supports and solved points. Review all other saved process layouts after changing orientation. Hollow parts can have inaccessible internal contacts.
5. **Check sliced paths** runs up to three local test slices of the active model with supports combined. The optional test requires Bambu Studio at `C:\Program Files\Bambu Studio\bambu-studio.exe`, a 0.4 mm nozzle, a 0.08 or 0.10 mm layer, zero or negative gap, enabled cut-away routes and a grounded footprint up to 184 × 184 mm. It uses local command-line defaults on a temporary test plate. It never sends a job to a printer.
6. The tool looks for disconnected starts in the positive extrusion paths, then tries short contacts and fallback branches. It offers a change only if the estimated count decreases, total disconnected area and visible island count do not increase, no new slicer warning appears on an initially clear slice and retract commands increase by at most 12% per pass. **Apply contacts** keeps existing supports. Undo reverses the change. Regenerating automatic supports later can replace these additions.

A disconnected start is a group of estimated extruded lines with no overlap on the previous layer. Small features, variable line widths and raster rounding affect the count. A connected region can still sag. Warnings can persist. Check the actual slicer preview with your nozzle, material, build plate and print profile. The combined check can differ from printing separate parts or separate support profiles.

### FDM 使用说明

旧项目可打开，建议另存副本。旧版可能无法识别连接壁等新结构。

1. 在“支撑”中选中要处理的模型并切换到 FDM。新配置默认层高 0.10 mm，可切换到 0.08 mm。0.4 mm 喷嘴默认接触直径 0.6 mm，接触间隙为零。负一层可让触点嵌入模型，但也可能增加拆除难度。
2. 选择“落地 + 树状”，点击“生成树状支撑并检测”。程序会使用多个偏移网格检查孤岛，优先保留可打印的支撑肩部，并尝试用短支撑补漏。请检查短支撑两端可能留下的痕迹。
3. 减少回抽时，先尝试“主干连接壁”的“轻量”模式，再重新生成支撑。轻量和延伸模式可分别连接相距不超过 5 和 7 mm 的主干。延伸模式会消耗更多材料，拆除时需要剪开连接壁。
4. 孤岛较多时可选“比较 FDM 打印角度”。应用新角度会替换当前模型的 FDM 支撑及已处理标记。空心模型内部可能出现难以拆除的支撑。
5. “检查切片路径”使用本机默认目录的 Bambu Studio，对当前模型与支撑合并后进行最多三次临时切片。仅适用于 0.4 mm 喷嘴、0.08 或 0.10 mm 层高、零或负间隙、允许剪断的路径，且支撑需落地，尺寸不超过 184 × 184 mm。此过程不会打印或上传文件。
6. 程序估算与上一层没有重叠的挤出区域，并尝试补撑。选择“应用补撑”可保留原有支撑并添加新触点。可撤销。请务必在最终打印配置下复核切片，尤其是薄壁、接触痕迹和支撑可拆性。

## Desktop guide

Run **Universal Slicer.exe** from its extracted Windows folder. Keep the other files beside it. This offline app uses Electron and WebGL. Blender is independent.

Click **简体中文** or **English** in the top bar to switch languages. The app remembers your preference on this computer. Project files work in either language.

解压整个文件夹后，运行 **Universal Slicer.exe**。点击顶栏的 **简体中文** 即可切换语言。导入 STL 或 OBJ 后，在“模型抬升高度”中设置模型最低点到打印平台的距离，默认为 4 mm。在“支撑”中选择当前模型并点击“自动支撑并检测”。按 **T** 选取两个表面，确认后创建双头支撑。按 **S** 涂刷表面，分别调整边缘与内部间距，按回车生成支撑。按 **I** 查看孤岛，按 **L** 逐层预览。保存项目可保留模型和可编辑的支撑。

树脂模式下，开启“合并相邻主干”后优先将分支连接到落地主干。“加固高支撑主干”会在空间允许时加粗底部，并在相邻细长主干间添加斜撑。若自动支撑后仍有孤岛，可点击孤岛列表中的“尝试双头支撑”。请检查橙色相交项。涂刷支撑的边缘触点沿涂刷轮廓等距分布，擦除的孔洞也有独立的轮廓。

## FDM tip padding

Open **Supports → FDM**. **Contact gap** and **Tip padding** edit one setting. Use **−1 Embed** for one layer of overlap, **0 Touch** for surface contact or **+1 Gap** for a layer of separation. Medium starts at +1 layer and Heavy starts at 0. Existing projects keep their current setting.

Enter a negative whole-layer count in **Contact gap** or enter **Tip padding** in millimeters. Padding rounds to the nearest layer, up to 12 layers. The number of layers stays fixed when layer height changes. For example, a gap of −4 gives 0.32 mm at 0.08 mm or 0.40 mm at 0.10 mm. Positive gaps allow up to eight layers of separation.

Padding extends the upper model contact upward from the fitted surface. It does not move the trunk, change the lower pad of a bridge or stick, or extend an end attached to a support. The overlap is excluded from collision warnings. Check the layer preview for penetration through thin details. Extra depth can fuse the tip or damage the surface during removal. On flat faces, extra material entirely inside the model can disappear during slicing.

Gap edits update fitted trees immediately. If a revised mesh, a very large air gap or other changed settings trigger a rebuild warning, use **Rebuild trees** before exporting. Keep a copy for older app versions.

**Try the comparison plates** in Examples. Choose **Tip padding 0.08 mm.stl** or **Tip padding 0.10 mm.stl** to match your printing layer height. Both STLs include the supports. Import the plate in millimeters as one object, keep its orientation and turn off automatic supports in the final slicer. The matching .uslice files contain the editable layouts. The five sloped samples have identical support patterns. Count the raised bars on top for the number of layers embedded, from blank through four. After printing, compare stability, removal effort and marks. Prefer the lowest depth that holds. The samples were checked in Bambu Studio with a 0.4 mm nozzle and a 0.20 mm first layer. They have not been physically printed.

**简体中文**　FDM 的“接触间隙”和“触点嵌入深度”同步调整。负数为嵌入层数，正数为留空层数。按毫米输入时取最接近的整层，最多嵌入 12 层。更改层高后保留层数。请先检查薄壁处是否穿透。Examples 文件夹内有 0.08 mm 和 0.10 mm 两套测试板。直接使用 STL 时请保留朝向，关闭切片软件的自动支撑。五个样件顶部的凸条数代表嵌入层数，空白代表零层。

## FDM plate and tree routing

In **Supports → FDM**, choose the routing mode and generate supports. To update an older project, use **Grow trees & check** to sample new overhangs. **Rebuild trees** keeps the current targets. Save a separate copy if you need to open your original layout in 0.6.0.

- **Plate + trees** uses the resin underside, flat rim and interior sampler and the Review island grid. The planner tries straight and sideways removal paths and shares suitable trunks. A blocked merge can keep a separate foot. For remaining targets it searches for nearby branches, smaller shoulders and offset plate feet that satisfy FDM size, slope and clearance checks.
- **Plate only** gives every accepted contact its own foot. It can still use an angled shoulder to go around the model. Select this mode before generating supports, or choose **Rebuild trees** to try it with your current targets.
- **Cut to remove** means the local route clears the model but a clear extraction direction for the whole tree was not established. Plan access for snips. Turn off **Tree settings → Allow cut-away routes** in the shared mode to use the earlier, more selective search. This may leave additional islands. The clearance check covers the active model. Review nearby manual supports and other parts separately.
- **Add** and **Surface** create editable FDM tree contacts. **Plate** forces a separate foot. Painted and manual contacts are retained when regenerating trees. Select the green tip to move it or use **Trunk offset** to change its path.
- **Bridge** and **Stick** create independent FDM connectors with horizontal pads. A lower model pad starts on the model and the upper one uses the configured gap. Click a tree to attach to its centerline. If a later rebuild removes the host, check Review for detached connectors. Steep two-point connections can be confirmed with a warning.
- Denser placement can increase travel and retractions even when the trunks merge. Increase **Support spacing** for fewer contacts. Always inspect the remaining islands and the final slicer's layer preview.

**简体中文**　FDM 默认使用“落地 + 树状”。先检测孤岛、悬垂、平面和边缘，再尝试共用主干或偏移落地。选择“仅落地”可让触点独立落地。部分路径需剪断后才能取出，可在树状设置中关闭此选项。“添加”和“涂刷”均使用 FDM 树状支撑。“落地”保留独立底脚。桥接和双头支撑使用扁平触点，也可连接树枝。升级旧项目后，点击“生成树状支撑并检测”重新采样，或点击“重建支撑树”保留原触点。

## Two print profiles per model

**Resin** and **FDM** share the source mesh until you apply **Thicken**. The first switch starts an empty support layout at the current pose. Later switches restore that model’s own orientation, placement, contacts, raft, solved markers, layer scan and print settings. The printer preset is remembered for each process on the whole plate. Replacing the source mesh updates both versions and keeps their separate placements. Check the contacts in both profiles after a revision. Old single-layout projects open in their saved process. Save a new copy for older releases before adding a second profile or FDM trees. Older versions cannot load the new dual-layout format.

1. Pick the active model and process. In **Prepare**, set the printer. Optionally use **Auto orient**. This compares projected overhang and height, with different costs for the two processes. The tilt limit applies to the current pose. Applying the suggested pose clears supports and island annotations for this model in this process. Undo restores the previous layout.
2. In **FDM** choose **0.08 mm**, **0.10 mm** or **0.16 mm**, or type a custom layer height. Set the nozzle and gap. New profiles use 0.6 mm contacts at a 0.4 mm nozzle with one layer of clearance and short line contacts. Zero gap may fuse or mark the model. Try a one-layer gap for easier separation. Check actual nozzle, material, first layer and thin wall handling in the final slicer.
3. Choose **Grow trees & check**. The planner searches downward and sideways exits, merges nearby paths into load-bearing trunks, and links the feet with low strips. Thin ties span different removal groups. Cut these before separating groups. The search is approximate. A single connected base is preferred and may be impossible around obstructions. The app reports blocked candidate paths separately from island markers.
4. For additional coverage, open **Islands → Support all**, then **Try sticks**. The first pass searches for extra short tree branches. The second attempts independent, nozzle-sized model-to-model connections that can leave two marks. Check access for removal. Inspect remaining red markers and add supports manually when needed.
5. Choose **Add tree tip** for another tree contact. Select a tree and drag the green tip, use **Snap here**, or specify a relative **Trunk offset**. Releasing a tip reroutes the connected layout. If a required tip is blocked, the previous layout stays in place. Set both offsets to zero to permit merging. The separate manual support tools remain available for independent posts and bridges. **Rebuild trees** refits existing targets after changing settings. **Grow trees & check** samples fresh targets and keeps edited tree tips. The tree planner checks the model and earlier removal groups. Check clearances to separately added manual supports yourself.
6. Translate or spin a model around Z to move the trees and base with it. Vertical movement stretches the stems above the feet. Tilting out of the print plane requires new routes. If a required contact cannot be routed, the previous pose is restored. **Arrange all** moves the currently displayed versions.
7. **Export STL → Resin** or **FDM** exports that version of every model with the chosen profile. The dialog shows how many models are included. The editing profile stays active. Output filenames include the process. Printer parameters and editable profiles remain in the project.

**简体中文**　树脂和 FDM 共用原始模型，分别保存姿态、位置、支撑、底筏、孤岛和参数。首次切换新配置时只沿用当前模型姿态。可在“准备”中自动定向，应用后清除当前配置的支撑。选择 FDM 层高和喷嘴，点击“生成树状支撑并检测”。零间隙有粘连风险。检查剩余孤岛，可依次尝试全部支撑和双头支撑。拖动绿色触点可重新布线。更改设置后点击“重建支撑树”。导出时选择所需配置，没有该配置的模型将跳过。双配置项目需使用新版程序打开。

## Other controls

- **Prepare → Printer** sets the printable width, depth and height for the whole project. Choose a named printer or **Custom size**. The violet outline marks the nominal printable footprint, centered on XY zero with the plate at Z zero. Changing printers leaves the placement, support mode and material profile alone. **View plate** fits the bed and any outlying models. **Arrange all** moves all parts with their supports and rafts in XY, using rows with 3 mm between bounding boxes. If the rows do not fit, the layout stays unchanged. Use **Center on plate** for a single part. Undo restores placement.
- **Supports → Shade overhangs** highlights downward faces from gold to orange. Use **Below (U)** and hide supports or enable **Isolate (O)** for a clear view. Lower **Overhang threshold** to highlight more slopes. The overlay shows slope, including areas already supported. Island markers and **Review** show other issues. The overlay is visual only and depends on the mesh’s face orientation.
- **Stick (T)** and **Bridge (B)** accept a model face or a visible support at either end. Select two different supports on the same model to connect them. An endpoint on a support snaps to the centerline and displays its support number. Press **Enter** or click the creation button. **Auto bridge (Shift + B)** routes from one model face. Drag a green endpoint to change its attachment. Turn off **Isolate** to pick other supports. Automatically fitted diagonal braces and rafts have no persistent anchors.
- Moving an attached support updates its connectors. Deleting the host removes dependent connectors as well. **Ctrl+Z** restores the edit. Saves retain the attachment references. Model contacts retain their bite or gap. A connection to a support joins the solid directly.
- **Open** reads previous version-one `.uslice` projects. The stored source mesh, placement, contacts and settings are loaded, and geometry is drawn by the current version. Opening a project leaves its file untouched. In **Review** choose **Lengthen short tips** to adjust eligible automatic resin tapers in place. This targets roughly 1 mm beyond the elbow radius, extending up to 2.4 mm from the elbow center where the route permits. Tight clearances can leave shorter tips. Use **Update supports** for a fresh automatic pass with the active model's settings. It keeps manual edits, surface brush supports, sticks and their supporting trunks. A plate-only project with automatic branches gets a second branch pass. Inspect the new islands and flagged supports before saving. Undo restores the old layout. Give the updated project a new name to retain both versions.

**简体中文**　在“准备 → 打印机”中选择预设或自定义打印范围。可查看整板并全部排版。“支撑 → 悬垂区域着色”按角度标出朝下的面，按 U 仰视。双头支撑和手动桥接的两端都可以选择模型或已有支撑。删除主支撑会同时删除依附的连接，可按 Ctrl+Z 撤销。旧版项目可直接打开。在“检查”中选择“加长短锥尖”以保留触点并优化锥度，或选择“更新支撑”以当前算法重新生成自动支撑。可按模型分别导出，或选择整板合并。勾选“支撑和底筏另存为一组”可将模型和支撑分开保存。

## Build plate supports first

In **Resin → Supports** choose a routing mode for the active model. **Mixed** keeps the existing combination of plate feet, shared trunks and model bridges. **Plate only** stays selected for that model when you save the project.

1. Choose **Plate only → Build plate trunks**. This replaces unedited automatic supports and keeps manual supports, including any existing manual bridges and branches. Every new support has its own plate foot. The router tries straight, offset and narrower paths. For a deeper obstruction it can place an extra elbow at the top of a vertical stem to angle around the model. It checks the foot, shafts, joints and tip against the model. A blocked contact can remain in the island list.
2. Optionally click **Add branches**. This keeps all existing feet and looks for smaller gaps on overhangs using 85% of the selected support spacing. It can also try uncovered islands. New branches attach to clear upright trunks within **Join distance**. The planner checks the loaded parent and branch. No model-to-model contacts are added. The independent **Reinforce tall trunks** setting can add diagonal braces in either pass.
3. For manual work, select **Plate (G)** on the left or **Add to plate** in the manual section. Click an underside or an island target. This tool always requests an independent foot, even in Mixed. When no clear route is found, it leaves the scene unchanged. Use **Bridge** or **Try sticks** explicitly for enclosed areas.
4. To move a lower contact off the model, select a bridge, branch or stick and choose **Convert to plate**. It keeps the upper contact and support ID and removes the old lower anchor on success. The converted trunk is manual. On failure the original stays intact. **Ctrl+Z** undoes a successful conversion.
5. **Plate only** also applies to Add, island fixing, automatic flat reinforcement and painted contacts. Switching modes alone leaves existing geometry untouched. Independent feet can crowd a raft and use more material. Inspect the result from below and recheck islands.

树脂模式下，在“支撑”中选择“仅落地”，点击“生成落地主干”。自动生成的每根支撑都有独立底脚，手动支撑保留。再按需点击“补充分支”，从现有主干填补较小的悬垂空隙。按 **G** 可手动添加落地支撑。选中桥接、分支或双头支撑后点击“转为落地支撑”，保留上方触点。若无法避开模型，原支撑保持不变。

## Reuse a support layout

1. Start with the Scout demo, or **Open** a model in STL or OBJ. Import assumes millimeters and Z up. New models start **4 mm** above the build plate. Drag **Support lift** under the print settings to change this height. Additional imports copy the active lift once.
2. Choose Resin or FDM. Use **Auto support & check**, inspect the result and **Save**. A .uslice project embeds the mesh, placement, settings, support joints and raft. Keep a copy for each revision.
3. In your modeling software, export just the revised mesh in the original coordinates. Keep the same origin, axis convention and scale. Disable automatic centering and dropping to the plate. STL does not store a separate pivot.
4. Open the saved project and click **Replace** (Ctrl+R). Open starts another job. Dropping STL or OBJ files adds them to the current plate and replaces the untouched startup demo. Replace applies the same transformation even when bounds change. It leaves every joint and foot in place. Ctrl+Z undoes replacement.
5. In **Review**, click **Repair supports** to keep attached posts, remove detached ones and search for nearby replacement undersides on the original model. The search checks up to 2 mm vertically and 1.5 mm horizontally. It then checks the supported layers for uncovered islands and adds candidates. When a parent is removed the planner attempts to reroute its branches at the original contacts. Check the remaining warnings. Ctrl+Z undoes the operation.
6. Alternatively, click a flagged row to edit that support. Orange marks possible problems. Contact checks use a 0.055 mm tolerance. Snap moves contacts to the nearest surface within 1 mm only when requested. Confirm the intended side on thin features. Run **Check islands** again after edits.
7. For a quick test, open Examples/Scout.uslice and replace with Examples/Scout revised.stl. One sole moved 0.35 mm. All 20 supports remain and six contacts need review.

## Working with Blender and multiple models

Use **Add models** or drop multiple STL or OBJ files together. New models start side by side. **Prepare** shows the full plate. Click a mesh or its name to select it. Drag the Move arrows or planes, or switch to Rotate and drag a ring. The pivot is the model bounds center. Exact placement also accepts numbers. Replace changes only the selected mesh and keeps its support coordinates.

### Work on one model at a time

In **Supports** and **Review**, select a name in **Active model**. The view, layer cut, island list, placement, repair, cleanup, support generation and raft controls all use that model. Returning to a model restores its own checklist. A mesh file with disconnected shells is still one model. Load parts as separate files to work on them independently.

New models copy the active settings once and start without a raft. Each model keeps both process layouts, their layer heights, support settings and brush settings. **Save** keeps the full plate. **Export STL** checks the exported models for support collisions. With multiple models you choose how to group the files. Check spacing between parts and choose compatible print settings before printing together.

### Move a supported model

Support lift measures the lowest point of the transformed mesh from the print bed. Before placing supports the app raises the active model if it is too low, including after rotation or replacement. Higher placements stay in place. This applies to automatic, island, repair, manual, brush and stick placement. The lift and new supports undo together. When moving existing supports in whole layers the lift rounds up to the next layer increment. A new scan can reveal new islands where the model previously touched the plate.

Horizontal moves carry the model, tips, shafts and raft together. The XY island samples follow the model. Lifting the model stretches the trunks below their branch joints. The contacts, elbows and branch junctions move with the model, while the feet stay on the plate. **Move Z in whole layers** is on by default. A requested 5.013 mm change at 0.05 mm layers becomes 5.000 mm. Turn this off in **Prepare** for fractional heights. A fractional move can change the first layer of a detail even with the tip still attached. Recheck after rotations and after lowering a model close to its feet.

**Prepare → Reuse this layout** records the original filename, original bounds and location of the file origin on the plate. Copy transform gives the 4×4 source-to-plate matrix as rows with translations in mm. Save a .uslice project to keep this record. An old project only knows the source it currently contains.

**Export in source coordinates** writes the active model in its original file frame and reverses placement on its supports. The support file includes the active model’s raft. Import the files in Blender with the same scale and axes used for the original export. Keep them together in world space. STL preserves vertex coordinates but cannot preserve a custom Blender object pivot. Avoid centering geometry or applying any additional placement during the round trip. Re-export just the changed model from Blender in those same coordinates and use Replace.

## Paint surface supports

1. Choose the active model and press **S** or click **Surface support** under Manual supports. Use **Below** to see the underside, or paint with a layer cut open.
2. Drag across the area. Turquoise shows the painted surface. Gold diamonds mark the rim, and lavender dots show the interior. The rim follows the outline of the paint, even partway across a curved face. Overlapping strokes share one outline. Erase a hole to add an inner outline. Each loop is divided into equal distances along the surface, including the closing gap. The result is inset by about 0.22 mm for standard resin tips. Sharp turns, narrow cuts and existing contacts can shorten or suppress individual gaps.
3. **Brush Ø** changes the width of the next stroke. Drag **Rim** or **Interior** spacing to update the preview and counts. The defaults are 1.2 mm on the rim and 2.4 mm inside. Lower spacing creates denser contacts. Uncheck either group to exclude it from both preview and placement. Both groups avoid existing tips.
4. **Normal limit** measures how much a face can tilt away from the first face in each stroke. Start at **15°** for a flat sole. Lower it to exclude bevels or increase it to include gentle curves. Start another stroke to paint a differently angled face. A red brush ring indicates a face outside the limit or another model.
5. Hold **Shift** while dragging or choose **Erase** to remove paint. **Ctrl+Z** undoes a stroke. **Ctrl+Y** redoes it. **Esc** cancels the draft. Place the supports before switching tools, changing models or saving.
6. Press **Enter** or **Place supports**. The app routes proposed contacts using the active model’s profile and trunk joining settings, skips blocked routes, and reports the counts. The resulting manual supports are editable and survive **Auto support**. **Ctrl+Z** now removes the whole batch. Use smaller sections for more than 600 proposed tips.

## Work through islands

1. Press **I** or click **Islands** at the top right of the viewport. Click **Check**. The floating checklist also opens after a scan finds islands. Drag its title bar to move it. Collapse it with the minus button or hide it with **I**. Closing the panel preserves the markers.
2. Click a visible red marker in Select or Add to support its exact underside directly. You can also select an island row. The view zooms to its layer and centers the gold target. Click the target or **Add here** to try a support at that island. Click elsewhere on the red or white cut in Add mode to pick a different contact. From above, the app looks directly down from the cut to the actual underside. **Bridge** tries an existing trunk or a lower surface. If you choose Bridge before selecting a row, clicking the gold target keeps that tool active for the placement. **Add here** uses the current routing mode and honors the Plate tool.
3. Stay on the layer to fine-tune a support. **V** selects, **A** adds, **B** bridges and **D** erases. **Bottom up (P)** removes lower layers and turns the camera under the model, keeping the contact face exposed. **Below (U)** changes only the viewing angle while clipped. **Isolate (O)** hides the raft and other posts during placement. The active support stays editable. Toggle it off to see the full layout. These view controls leave checking and export unchanged. Use the arrows beside **Add here** to focus another island. Use **F** to fit the job. Toggle the cut with **L**. Preparing a model or opening a file exits the cut.
4. Click **Check** again after edits to recompute the layer outlines and list. Red markers are saved with the project. Switching profiles leaves markers at their last scanned height. Check again to update them for a different layer height.

### Where the marker sits

The row shows the height at the middle of the sampled layer. **Surface Z** shows the actual mesh contact under that sample. Hover for its XYZ coordinates. The red dot and gold target use that same contact. If the center has no surface, the app tries other samples on the same island. **No surface found in this layer** means the cut is available for inspection but no dot or snap target could be placed.

Select a row and click **Mark solved** to dismiss a false alarm without creating geometry. The checklist, red layer highlights and automatic island passes skip that location. Ordinary overhang and flat-area sampling still run independently. Press **Ctrl+Z** to undo or expand **Solved manually** and click **Restore** beside a location. A supported location stays hidden until it needs support again.

Save the **.uslice** project to keep these decisions. The app tracks each point on its model and checks whether it still lies in the detected island. Changing the slice or placement can reveal a different island. **Clear markers** clears the current scan. **Replace** resets manual decisions on just the revised model so new geometry can be checked.

## Stick · two manually placed tips

An Auto resin stick starts at **0.30 mm** in the center and can go down to **0.10 mm**. Change **Center Ø** before creation or select a stick and use **Ctrl + wheel** in 0.05 mm steps. Trunk diameter, minimum trunk and new support size have no effect on sticks. Both ends start at 0.15 mm. Set the tip diameter separately or choose a preset. Tips narrow to fit the center. New FDM sticks have one-nozzle contacts. The center starts at 1.6 nozzle widths (at least 0.30 mm) and can be reduced to one nozzle width (at least 0.20 mm).

1. Choose **Stick (T)**. Click a model surface or a visible support for endpoint A. You can use a red marker or focus an island and click **Use point**.
2. Reveal the second surface with the layer slider, **Bottom up (P)** or **Below (U)**. The first point stays pinned. Click the second surface for B. Either point can come first.
3. Inspect the preview and adjust **Center Ø** if needed. Click A or B in the sidebar to replace that point. If the stick crosses the model, the preview turns orange. Click **Create anyway** or press **Enter** to accept the intersection. You can also drag an existing stick endpoint into a crossing. The stick stays flagged in **Review**, so **Remove intersecting supports** will include it. Missing or detached endpoints, coincident points and insufficient FDM gap still prevent creation.
4. Click **Create stick** or press **Enter**. **Esc** cancels. The preview is temporary and never exports. Once confirmed, the stick has two thin contacts and a shared center ring, with no foot or elbow. Select it and drag either green end to revise placement. At model contacts the upper tip uses the current FDM gap. Resin uses the configured contact depth on model surfaces.

## Snap an existing tip to an island

Select a support, press **I**, then choose an island on the same model. Use **Snap here** in the checklist or the selected support panel. This moves the existing upper tip to the measured face. The root stays fixed. A normal support can lower its elbow along the same trunk to clear an obstruction. A stick keeps its opposite end fixed.

If all usable paths cross the model, both controls turn amber and show **Snap anyway**. Click either one to accept the crossing in a single step. The affected supports stay flagged in **Review** and remain eligible for **Remove intersecting supports**. **Snap anyway** and **Create anyway** let the intended upper contact clear an island while the obstructed shaft receives no credit. **Ctrl+Z** restores the prior placement. Missing surface contacts, insufficient height and invalid FDM gaps still block the move. Automatic placement continues to skip blocked routes.

## Tiny islands

Expand **Tiny islands** in the floating checklist. **Ignore below** is an area in square printer pixels. **Pixel pitch** is the physical XY pixel size in micrometers. The default is 1 px² at an example pitch of 35 µm, equivalent to 0.001225 mm². Set the pitch for your printer. A 4K resolution by itself does not give the pixel size. Enter 0 for the area to disable filtering.

The filter checks the physical section of small detected candidates and the immediately adjacent layers. It keeps continuing features and ambiguous outlines. It affects the plate scan, automatic island placement and preview highlights. The checklist shows the number it hid. Extremely small features can fall between the initial scan samples even with filtering disabled.

## Automatic island supports

1. Click **Support all** in the floating panel or **Review → Support islands**. Each new target starts with a straight post to the plate. If it intersects the model, the planner tries moving the trunk, thinning it, joining a nearby trunk or anchoring to a lower model surface. Automatic placement may try other pixels of the same island. A direct marker click stays pinned to the face under that marker. With **Join nearby trunks** enabled, clear plate routes can share a root after the branch and thickened parent pass clearance. **Join distance** limits horizontal spacing between elbows. It defaults to 6 mm. The automatic pass follows the same island strategy before overhang sampling.
2. If no path clears, the planner skips that support and reports the island for manual placement. For existing intersections, use **Review → Remove intersecting supports** on the active model. Cleanup leaves unrelated supports and detached contacts alone. It reroutes branches if their trunk is removed and drops branches that have no safe route. Check the islands again afterward. **Ctrl+Z** undoes the entire cleanup. Click a flagged row in Review to center it in X-ray mode. An island closer to the bed than the requested FDM gap may have no printable shaft height.
3. A valid tip, taper, shaft, elbow or foot reaching the scanned footprint can clear its marker. The check accounts for the intended FDM gap and small differences from layer sampling. Moving the support clear or deleting it exposes the marker again until the next scan. Clear markers removes the stored list. Undo and redo restore the corresponding marker state.
4. **Minimum trunk Ø** starts at 0.4 mm for each profile. The planner tries the normal diameter first. The minimum also applies to manual trunks. FDM nozzle, height and contact limits can make the actual shaft thicker. Change the minimum before generating supports. Existing posts in older projects can thicken when first opened if they were thinner than this minimum.
5. Angled tips keep circular sections along the contact axis. Separate round elbow joints connect the tapers to the shaft. In very short, straight model bridges, the two aligned pieces can share a circular rim to fit the slot. Exported supports can contain overlapping closed solids. Check that your destination slicer combines overlaps.

## Resin trees and stick recovery

- **Join nearby trunks** checks shared branches before adding another model contact. A second pass can replace an early bridge when a later trunk offers a clear connection. Short branches can be slimmer. The planner checks both the branch and the parent at its loaded width. It keeps model bridges in slots without a safe path out.
- **Reinforce tall trunks** starts enabled for new resin models. Switch it on for an older saved project to opt in. With room to spare, the lower shaft widens toward the foot. Slender trunks at least 11 mm tall with a height-to-diameter ratio of 10 or more can receive diagonal braces to neighbors up to 8 mm away. Braces are part of the trunk mesh. Move a trunk to refit them, or uncheck the option to remove them. They add material. Inspect the result before printing.
- After a scan, click **Try sticks on remaining islands** under Auto or **Try sticks** on the floating checklist. This optional pass preserves current supports and searches the active model for a lower surface within 6 mm. It tries a 0.30 mm stick, then 0.20 mm in tight spaces. Both ends remain editable. A small side overlap can appear in orange if the inner core clears. Review these before printing. Unverified crossings leave the marker visible. Repeating the pass skips existing tips. **Ctrl+Z** undoes the batch. A fresh Auto pass replaces unedited automatic sticks.
- **Try sticks** uses the current list. Use **Check** again after moving or replacing a model to refresh layer positions.

## Rafts

**Automatic raft** is on for each new model under **Supports → Build plate**. The first plate foot creates the raft, including when you use **Auto support & check**, click an island or paint supports. The raft follows changes in foot position, width and print profile. Removing the last plate foot clears the raft. Sticks and model-to-model bridges alone need no raft.

Open **Raft shape & rim** to choose the fitted convex **Hull**, rounded **Box** or **Circle**. Leave room between models for both rims. If the active mesh enters the bounding box of the proposed raft, the app skips it and shows a clearance warning here. Raise the model or reduce the raft dimensions. This check includes the space inside the rim and can be conservative.

Turn **Automatic raft** off to remove the raft and keep it off for this model. You can then use **Add raft**, **Refit raft** and **Remove raft** manually. With no plate feet, a manual raft follows the projected model footprint. Manual placement bypasses the clearance check. Projects saved with an existing raft before version 0.5.6 retain it in manual mode.

- Resin starts at 0.8 mm thick with a 2 mm margin, 1.5 mm outward flare and a raised 0.6 mm rim for tool access. Set **Raised rim** to zero for a level top.
- FDM uses a flared bottom for bed contact. Nozzle size and layer height determine the dimensions. Each profile remembers its outline.

## Controls

- Middle drag anywhere in the viewport orbits. Shift + middle drag or right drag pans, wheel zooms around the view center, F fits and U looks underneath.
- V selects. Drag the blue arrow to change upper elbow Z. Drag the gold XY pad, shaft or upper elbow to move the trunk while the surface point stays fixed. The taper runs directly to the contact. Drag green surface handles on the visible mesh. Use Ctrl + wheel over the viewport or Trunk Ø to resize one shaft. Zero restores automatic thickness. The X-ray icon helps select obscured supports.
- A tries a plate support at the clicked underside, then a bridge if blocked. B starts a two-point bridge. Shift + B finds a lower anchor automatically. D erases. Esc returns to Select. Deleting a shared trunk returns its branches to separate feet.
- Auto replaces automatic supports and keeps manual edits. **Overhang threshold** starts at 40° from vertical for new profiles. Lower angles include more slopes. Higher angles focus on flatter undersides. Saved projects retain their angles. **Reinforce flat areas** starts enabled, including on first opening an older project. It detects connected undersides of roughly 12 mm² or larger, prioritizes rims and distributes the remaining contacts across the interior. On very large patches the spacing increases to cover the full area within the contact limit. **Support flat areas only** adds to existing supports.
- Drag any numeric field horizontally to scrub. Hold Shift for finer control. Click to type. Both profiles keep layer height separate from the preview layer number. Saved heights above 1 mm from the early slider bug reset to the profile default on load.
- L toggles layer preview. Scrub the slider or step with arrows. White shows model sections, aqua shows supports, green outlines the cut and red indicates possible islands. The colored cut represents the job. Isolate hides support cross sections. Add, adjust and erase supports directly on the clipped view.
- Resin and FDM keep separate settings. New FDM profiles start at a one-layer gap. Choose Heavy for zero gap. Nozzle, height and branch count set minimum dimensions. Check very short bridges when changing profiles.

## Output and limits

Choose **Export STL** to save the current plate in print coordinates.

- **Per model** is the default for multiple models. Pick a folder. Each part gets a numbered STL containing its own supports and raft. Repeat exports replace matching files unless you clear **Replace existing STL files**.
- **Combined plate** keeps the whole arrangement in a single STL. Clear **Separate supports and rafts** to include everything in the same file.
- **Separate supports and rafts** works with either grouping. It defaults on for FDM exports. A model with support geometry gets aligned `_model.stl` and `_supports.stl` files. The support file includes the raft. A bare model gets one STL. Import corresponding files together as parts of one object to retain alignment in the printer slicer.
- The bounds check includes models, supports and rafts. Warnings allow export without cropping or scaling. A printer preset checks rectangular limits only. Check keep-out zones, overlap, margins and material compatibility in your final slicer. The drawn plate, overhang colors, handles and markers are excluded. STL carries geometry only. This app does not generate printer-specific toolpaths or exposure files.

Inspect the result in the destination slicer. Open edges and overlaps are accepted. Invalid and zero-area triangles are discarded. Unbalanced scanlines use approximate fill. Thin features, reversed shells and intentional FDM gaps can give false or missing islands. The clearance check compares nearby triangles to shafts, joints, taper bodies and feet. It allows intended contact near each tip. It cannot guarantee clearance, especially on damaged geometry. Flagged posts remain in STL output if you confirm export. Inspect orange posts before printing. A pass lists up to 3,000 islands and can add another 600 overhang or flat supports. Resolution starts at 0.085 mm and coarsens for large bounds. 

## Printer specifications

Each link opens the manufacturer’s specifications or manual. Print volumes use width × depth × height in millimeters. Where marketing dimensions are rounded, the preset uses the manufacturer’s detailed manual or FAQ.

| Process | Printer | X × Y × Z in mm |
| --- | --- | --- |
| Resin | [Elegoo Mars 4 Ultra](https://us.elegoo.com/products/elegoo-mars-4-ultra-msla-resin-3d-printer-with-9k-mono-lcd) | 153.36 × 77.76 × 165 |
| Resin | [Elegoo Mars 5 Ultra](https://www.elegoo.com/products/mars-5-ultra-9k-7inch-monochrome-lcd-resin-3d-printer) | 153.36 × 77.76 × 165 |
| Resin | [Elegoo Saturn 3 Ultra](https://www.elegoo.com/products/elegoo-saturn-3-ultra-resin-3d-printer-12k) | 218.88 × 122.88 × 260 |
| Resin | [Elegoo Saturn 4 Ultra 12K](https://www.elegoo.com/pages/elegoo-saturn-4-ultra) | 218.88 × 122.88 × 220 |
| Resin | [Elegoo Saturn 4 Ultra 16K](https://global.elegoo.com/products/saturn-4-ultra-16k-10inch-monochrome-lcd-resin-3d-printer) | 211.68 × 118.37 × 220 |
| Resin | [Elegoo Jupiter SE](https://www.elegoo.com/collections/lcd-printers/products/jupiter-se) | 277.848 × 156.264 × 300 |
| Resin | [Anycubic Photon Mono 4](https://www.anycubic.com/en/photon-mono-4) | 153.4 × 87 × 165 |
| Resin | [Anycubic Photon Mono 4 Ultra](https://wiki.anycubic.com/%E5%90%84%E6%9C%BA%E5%9E%8B%E8%AF%B4%E6%98%8E%E4%B9%A6/m4u/Photon%2BMono%2B4%2BUltra-EN-V0.0.3.pdf#page=7) | 153.4 × 87 × 165 |
| Resin | [Anycubic Photon Mono X 6Ks](https://store.anycubic.com/products/photon-mono-x-6ks) | 195.84 × 122.4 × 200 |
| Resin | [Anycubic Photon Mono M7 Pro](https://wiki.anycubic.com/photon-mono-m7-pro/Photon%20Mono%20M7%20Pro-EN-V0.1.0.pdf#page=8) | 223.64 × 126.48 × 230 |
| Resin | [Anycubic Photon Mono M7 Max](https://wiki.anycubic.com/en/resin-3d-printer/anycubic-photon-mono-m7-max/faq) | 297.5 × 164 × 300 |
| Resin | [Creality HALOT R6](https://cdn.creality.com/ow/official/caefb0c7-fa70-4132-9b3d-e0f9524ee60f.pdf#page=20) | 130.56 × 82.62 × 160 |
| Resin | [Creality HALOT-MAGE PRO](https://www.creality.com/products/halot-mage-pro-3d-printer) | 228 × 128 × 230 |
| Resin | [Creality HALOT-MAGE S](https://www.creality.com/products/creality-halot-mage-s) | 223 × 126 × 230 |
| Resin | [Phrozen Sonic Mini 8K S](https://helpcenter.phrozen3d.com/hc/en-us/categories/18816073247129-Sonic-Mini-8K-S) | 165 × 72 × 170 |
| FDM | [Creality Ender-3 V3 SE](https://www.creality.com/support/creality-ender-3-v3-se) | 220 × 220 × 250 |
| FDM | [Creality K1 Max](https://www.creality.com/support/creality-k1-max-3d-printer) | 300 × 300 × 300 |
| FDM | [Bambu Lab A1 mini](https://cdn1.bambulab.com/documentation/quick-start-f507128172bdf/Quick%20start%20guide%20-%20A1%20mini-EN.pdf#page=14) | 180 × 180 × 180 |
| FDM | [Bambu Lab A1](https://cdn1.bambulab.com/documentation/quick-start-a75adcb1d5d5e/Quick%20Start%20Guide%20for%20A1.pdf#page=22) | 256 × 256 × 256 |
| FDM | [Bambu Lab P1S](https://cdn1.bambulab.com/documentation/quick-start-59b0cefdc0fc4/P1S/English%20version-Quick%20Start%20Guide%20for%20P1S.pdf#page=13) | 256 × 256 × 256 |

## Source build

From the standalone source directory on Windows with Node 24, run `npm ci`, `npm test`, then `npm start`. To run the desktop tests, run `node build.mjs` then `node_modules\electron\dist\electron.exe smoke.cjs`. Set `SLICER_TEST_LOCAL_PATHS=1` to include an installed Bambu Studio. Run `package.ps1` to create the portable folder and ZIP.
