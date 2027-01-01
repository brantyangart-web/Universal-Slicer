const {contextBridge,ipcRenderer,webUtils}=require('electron')
contextBridge.exposeInMainWorld('desktop',{
 printerDefaults:choice=>ipcRenderer.sendSync('printer-defaults',choice),
 projectFile:file=>ipcRenderer.invoke('project-file',file?webUtils.getPathForFile(file):''),
 agentInfo:()=>ipcRenderer.invoke('agent-info'),
 agentEnable:on=>ipcRenderer.invoke('agent-enable',on),
 onAgent:handler=>ipcRenderer.on('agent-call',(_,message)=>handler(message)),
 agentAnswer:payload=>ipcRenderer.send('agent-answer',payload),
 pathCheck:payload=>ipcRenderer.invoke('pathCheck',payload),stopCheck:()=>ipcRenderer.send('stopCheck'),save:payload=>ipcRenderer.invoke('save',payload),language:lang=>ipcRenderer.send('language',lang)})
