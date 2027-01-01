# Connect Universal Slicer to LM Studio

## Live MCP for the selected model

1. Run Universal Slicer 0.6.10 or later. Open any mesh or project and select a model and profile. Unsaved changes are included. Finish any brush stroke or two-point draft first.
2. Click **MCP → Enable live MCP** in the top bar. Enable it each time you open a new window.
3. In LM Studio / Bionic, open **Settings → MCP → Add custom MCP** (设置 → MCP → 添加自定义 MCP). Choose a local command (stdio). Name it **Universal Slicer**. Use **Copy command** from the slicer for 命令 and **Copy argument** for one 参数 entry. The command runs Node.js 20 or newer. The argument is the entire path ending in `Agent\slicer-live.cjs`. Keep spaces in that one entry. Do not add a model path, quotes or other flags. For a client that accepts a JSON configuration, use **Copy MCP JSON** instead.
4. Close the setup panel with **Done**, enable the server in the chat client and start a new tool-enabled chat. Disable older per-file slicer connections if they are also listed. Keep the same server entry when switching parts. If you move the extracted program folder, copy its updated argument.
5. Try this prompt with Qwen.

> Use Universal Slicer MCP. First call inspect_supports with section summary. Report the active model, process, support count, islands and fusion risks. Inspect affected support IDs before editing. On a resin character, propose one targeted improvement using propose_supports. Keep contacts small and do not increase collisions or unsupported islands. Compare against the original, then wait for me to decide in the slicer.

The server offers five tools. **inspect_supports**, **probe_surface** and **propose_supports** use the same geometry checks as offline projects. **capture_view** returns an isolated PNG of this part, without the desktop. Set angle to iso, front, back, left, right, top, bottom or below. Add a support id for a close-up or a candidate ID to inspect an alternative. Below, bottom and detail views hide the raft. Use numeric tools alone for a model that cannot read images. **show_candidate** restores a numbered preview.

Each proposal opens an interactive 3D comparison. Switch between Original and Proposed and orbit or zoom. Gold highlights changed posts. The table compares both against the same starting geometry. **Accept proposal** applies the active profile's edits in one undo step and runs the slicer checks. **Reject** or Esc discards the trials. The live agent cannot accept, export or write files. Save the project yourself when ready.

After editing, switching models or profiles, accepting, rejecting or reconnecting, inspect again. Old candidate references expire. An expired session cannot apply a proposal to another model. Use one client with one enabled slicer window. The MCP button turns green while enabled and displays an ellipsis during analysis. Disable it to disconnect. The app and adapter communicate through a local pipe. Only enable trusted clients. If your chat client uses an external model, it may forward tool results and pictures to its provider.

## Offline support passes

This adapter runs on your computer. It uses the geometry, support and layer-check modules bundled with Universal Slicer. It does not start an inference server or install a model. A local agent client with MCP tool support can choose the edits. Scripts can use the same tools over JSON lines. The desktop window can stay closed.

### Configure a fixed .uslice file

1. In the desktop app, save your plate as a .uslice project. Set the desired process on each model. The agent sees the last saved state, including manual supports and solved markers.
2. Open PowerShell in the extracted **Agent** directory. With Node.js 20 or newer available, run the following command. Set the project path and 1-based model number to match your file.

```powershell
node .\slicer-agent.cjs --project "..\Examples\Scout.uslice" --model 1 --out "..\Candidates" --config
```

3. Copy the resulting JSON into the local client's MCP settings. Merge the named entry into any existing mcpServers object. Alternatively, configure a stdio server with the command and arguments in that entry. Restart that server when you change the input. Omit --out to disable writing. A fresh session discards unsaved attempts. Allow enough time for the first layer scan on a large model.

The server is scoped to one part of one saved file and its active process. It accepts no filenames from tool calls, opens no network port and never overwrites a project. Saving writes a full plate copy and an adjacent .uslice.json comparison in the configured directory. The original project and unrelated parts remain available. The agent's own client determines whether prompts and tool outputs stay on the machine.

## Example instruction for an agent

> Inspect the first model and list the worst fusion risks. Compare a Character refit to the original. Try moving individual shafts by small offsets, keeping model contacts in place. Recheck each proposed batch. Do not trade fewer islands for new collisions, near misses or weaker anchors. Save the best improved candidate only. Summarize any remaining warnings for manual inspection.

## Script interface

Run the same command without --config and without --mcp. Send one JSON object per line, with all related calls in the same process. A successful reply has ok and result fields. An invalid edit returns an error and discards the whole attempted batch. The following example uses the included Scout project.

```jsonl
{"tool":"inspect_supports"}
{"tool":"inspect_supports","arguments":{"section":"supports","issue":"fusion","limit":10}}
{"tool":"inspect_supports","arguments":{"section":"islands","limit":10}}
{"tool":"propose_supports","arguments":{"edits":[{"op":"add","island":1}]}}
{"tool":"propose_supports","arguments":{"candidate":1,"edits":[{"op":"remove","id":21}]}}
{"tool":"save_candidate","arguments":{"candidate":1}}
```

The first proposal on Scout adds a tip to the first uncovered island. The second removes it. Only the first copy is saved. Use the returned IDs on other files.

## Tool reference

- **inspect_supports** accepts candidate, section (summary, supports or islands), optional id or issue, offset and limit (1–100). Summary includes measured areas and warnings. Support records include the actual dimensions. For shared trunks, stem is the input width and trunk includes branch load. The island tip is a surface position. A null tip needs further inspection.
- **probe_surface** accepts from in XYZ plate millimeters, an optional search limit in mm and optionally an array of up to 32 direction vectors. Without directions it returns the nearest point. With directions it returns the first model hit per ray, including its normal, or null. Rays skip the first 0.005 mm. Check both ends of a proposed stick on the actual mesh.
- **propose_supports** takes an optional candidate and an edits array of 1–40 operations. Zero is always the original. The most recent five trial states stay available. Fork the same parent to compare strategies. The result includes before, after, comparison against the parent and vsOriginal. Reinspect a proposal before its next edit. Support and island numbers can change.
- **save_candidate** takes a positive candidate ID and writes a new .uslice plus a JSON report when --out was supplied. Open the copy in Print Check and run Review before exporting.

All coordinates are in world/plate millimeters, with Z up. A supplied contact snaps at most 0.08 mm. Operations accept the following fields.

| Operation | Fields and effect |
| --- | --- |
| refit | Optional style auto, character or base. Resizes resin contacts and moves eligible shafts, including manual placements. |
| move | id and delta [dx,dy,dz]. Translate the shaft in XY and shift the upper joint in Z. Maximum 5 mm per axis. |
| strength | id and grade Light, Medium or Heavy. Optional matchContact true also sizes eligible tips. Bridges have separate widths and keep both contacts thin. |
| resize | id and diameter in mm for the stem, or contact for resin plate and branch tips in the range 0.15–0.60 mm. |
| add | tip [x,y,z] or island number, optional plate boolean. Requires existing support lift. |
| snap | id with tip or island. Retarget the upper contact. |
| stick, bridge | root and tip [x,y,z] on the model, optional diameter. Review any interference. |
| remove | id. Children are rerouted when feasible. Remove linked dependents explicitly first. |

Use one FDM tree edit per proposal. Negative IDs refer to tree tips and support snap or remove. Add grows a native tree in FDM. Other operations act on positive post IDs. FDM path results in the printer slicer still need separate verification. If an operation asks for more lift, use the desktop app to lift and save the project first.

## Interpreting the comparison

All compared counts are lower-is-better. A proposal is **better** only when a metric improves and none regress. **Mixed** means improvements and regressions coexist. **Worse** means only regressions. **Unchanged** refers to the monitored counts, which can stay equal when the problem locations change. Inspect IDs and layer views before choosing. The score includes invalid supports, island count, bed contact risk, early anchor deficit, fusion margin, very close bodies, crowded ends and other geometry warnings. A smaller support count alone earns no improvement. The checker cannot predict actual resin cure, lift forces, material strength, shrinkage, extrusion or a physical print.

## 简体中文

在桌面版选好树脂或 FDM 并保存 .uslice。使用上面的 PowerShell 命令，指定文件和从 1 开始的模型编号。把输出的配置合并到支持 MCP 标准输入输出的本地客户端。去掉 --out 即可禁用保存。每个服务只处理指定模型，切换项目或重新保存后需重启该服务。

先用 inspect_supports 获取风险和孤岛，用 probe_surface 查找表面坐标，再用 propose_supports 提出修改。0 代表原始方案，可保留最近五个候选方案。better 表示各项均未退步且至少一项改善，mixed 表示有利有弊，worse 表示退步，unchanged 表示统计指标未变。save_candidate 另存整个工程和对比报告。实际打印前请打开副本，重新进行打印检查并确认剩余风险。
