/* New Year greeting: decides before first paint. 31 Dec to 7 Jan by the visitor's own clock, once a day,
   not when a link goes to a section. ?newyear plays it any time. If it can't load, the page just opens. */
(function(){try{
  var d=new Date(),m=d.getMonth(),n=d.getDate(),h=document.documentElement;
  if(!/[?&]newyear\b/.test(location.search)&&(!(m===11&&n===31||m===0&&n<8)||location.hash||localStorage.getItem('newyear')===d.toDateString()))return;
  var s=document.createElement('script'),off=function(){if(!window.newYearOn)h.classList.remove('ny')};
  h.classList.add('ny');s.src='/newyear.js';s.onerror=off;document.head.appendChild(s);setTimeout(off,2000);
}catch(e){}})();
