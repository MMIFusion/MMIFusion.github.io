// The manuscript editor keeps its native textarea as its serializable source.
function sourceField(page) {
  const source=page.locator('#sub-source');
  const visible=page.locator('#sub-code-editor:visible, #sub-source:visible').first();
  return {
    fill: value=>source.evaluate((node,text)=>{
      if(window.SubmissionSource?.active()) window.SubmissionSource.setValue(text);
      else {node.value=text;node.dispatchEvent(new Event('input',{bubbles:true}));}
    },value),
    inputValue: ()=>source.inputValue(),
    isVisible: ()=>visible.isVisible(),
    boundingBox: ()=>visible.boundingBox()
  };
}
module.exports={sourceField};
