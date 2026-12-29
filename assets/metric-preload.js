// 普通入口先取默认农场的两张输入图。查公式、恢复实验和节省流量时按需读取。
(() => {
  if (location.search || (location.hash && location.hash!=='#metric-lab') ||
      document.hidden || navigator.connection?.saveData) return;
  const version=document.currentScript.dataset.sampleVersion;
  for (const role of ['ir','vis']) {
    const link=document.createElement('link');
    link.rel='preload';
    link.as='image';
    link.href='assets/metric-samples/tno-'+role+'.png?v='+version;
    document.head.append(link);
  }
})();
