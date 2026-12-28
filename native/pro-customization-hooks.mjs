// Apply narrowly scoped hooks only to the native copy. Fail the build if the
// reviewed 1.1 profile editor contract changes; do not silently drop integration.
export function installProCustomization(html){
 function replaceOnce(before,after){
   if(html.split(before).length!==2)throw Error('Pro style integration anchor changed: '+before.slice(0,100));
   html=html.replace(before,after);
 }
 replaceOnce('</head>','<link rel="stylesheet" href="app-pro-customize.css">\n</head>');
 replaceOnce('  renderOwnRewardPreview();\n  renderContributorProgress();','  renderOwnRewardPreview();\n  window.TableRecProStyle?.renderOwn();\n  renderContributorProgress();');
 replaceOnce('  document.getElementById("publicProfileName").textContent="Loading...";','  document.getElementById("publicProfileName").textContent="Loading...";\n  window.TableRecProStyle?.clearPublic();');
 replaceOnce('  viewedProfile=p;','  viewedProfile=p;\n  void window.TableRecProStyle?.renderPublic(p.id);');
 replaceOnce('function closePublicProfile(){','function closePublicProfile(){\n  window.TableRecProStyle?.clearPublic();');
 replaceOnce(' return {dirty:name||username||title||badges,name,username,title,badges,identity};',' const cosmetics=window.TableRecProStyle?.dirty(state.account)===true;\n return {dirty:name||username||title||badges||cosmetics,name,username,title,badges,cosmetics,identity};');
 replaceOnce(' button.textContent=state.busy?"Saving…":"Save Changes";',' button.textContent=state.busy?"Saving…":"Save Changes";\n window.TableRecProStyle?.setBusy(state.busy);');
 replaceOnce(' void trLoadProfileEditorChoices();\n}',' void trLoadProfileEditorChoices();\n void window.TableRecProStyle?.openEditor(account);\n}');
 replaceOnce('function trResetProfileEditor(){','function trResetProfileEditor(){\n window.TableRecProStyle?.resetEditor();');
 replaceOnce('  trResetProfileEditor();renderProfile();','  if(changes.cosmetics){\n   if(!trProfileEditorCurrent(state))return;\n   if(await window.TableRecProStyle?.saveEditor(state.account))saved.push("Pro style");\n   if(!trProfileEditorCurrent(state))return;\n  }\n  trResetProfileEditor();renderProfile();');
 replaceOnce('<div id="trProfileTitleHint" class="muted tr-edit-hint"></div></section>','<div id="trProfileTitleHint" class="muted tr-edit-hint"></div><div id="trProTitles" hidden></div></section>');
 replaceOnce('<div id="badgePicker"></div></section>','<div id="badgePicker"></div><div id="trProBadges" hidden></div></section>');
 return html;
}

