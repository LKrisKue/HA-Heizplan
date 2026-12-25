/* Automatisch gebaut aus frontend/src – nicht von Hand ändern. */
var dr=Object.defineProperty;var pr=Object.getOwnPropertyDescriptor;var k=(s,t,e,r)=>{for(var i=r>1?void 0:r?pr(t,e):t,n=s.length-1,o;n>=0;n--)(o=s[n])&&(i=(r?o(t,e,i):o(i))||i);return r&&i&&dr(t,e,i),i};var $=(s,t)=>{customElements.get(s)||customElements.define(s,t)},Ee=s=>console.info(`%c ${s} %c 1.8.0 `,"background:#E8701E;color:#fff","background:#333;color:#fff");var zt=globalThis,Pt=zt.ShadowRoot&&(zt.ShadyCSS===void 0||zt.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,le=Symbol(),Re=new WeakMap,bt=class{constructor(t,e,r){if(this._$cssResult$=!0,r!==le)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=t,this.t=e}get styleSheet(){let t=this.o,e=this.t;if(Pt&&t===void 0){let r=e!==void 0&&e.length===1;r&&(t=Re.get(e)),t===void 0&&((this.o=t=new CSSStyleSheet).replaceSync(this.cssText),r&&Re.set(e,t))}return t}toString(){return this.cssText}},Te=s=>new bt(typeof s=="string"?s:s+"",void 0,le),w=(s,...t)=>{let e=s.length===1?s[0]:t.reduce((r,i,n)=>r+(o=>{if(o._$cssResult$===!0)return o.cssText;if(typeof o=="number")return o;throw Error("Value passed to 'css' function must be a 'css' function result: "+o+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(i)+s[n+1],s[0]);return new bt(e,s,le)},Ce=(s,t)=>{if(Pt)s.adoptedStyleSheets=t.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let e of t){let r=document.createElement("style"),i=zt.litNonce;i!==void 0&&r.setAttribute("nonce",i),r.textContent=e.cssText,s.appendChild(r)}},ce=Pt?s=>s:s=>s instanceof CSSStyleSheet?(t=>{let e="";for(let r of t.cssRules)e+=r.cssText;return Te(e)})(s):s;var{is:hr,defineProperty:mr,getOwnPropertyDescriptor:ur,getOwnPropertyNames:gr,getOwnPropertySymbols:fr,getPrototypeOf:br}=Object,Lt=globalThis,De=Lt.trustedTypes,vr=De?De.emptyScript:"",yr=Lt.reactiveElementPolyfillSupport,vt=(s,t)=>s,yt={toAttribute(s,t){switch(t){case Boolean:s=s?vr:null;break;case Object:case Array:s=s==null?s:JSON.stringify(s)}return s},fromAttribute(s,t){let e=s;switch(t){case Boolean:e=s!==null;break;case Number:e=s===null?null:Number(s);break;case Object:case Array:try{e=JSON.parse(s)}catch{e=null}}return e}},Mt=(s,t)=>!hr(s,t),ze={attribute:!0,type:String,converter:yt,reflect:!1,useDefault:!1,hasChanged:Mt};Symbol.metadata??=Symbol("metadata"),Lt.litPropertyMetadata??=new WeakMap;var H=class extends HTMLElement{static addInitializer(t){this._$Ei(),(this.l??=[]).push(t)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(t,e=ze){if(e.state&&(e.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(t)&&((e=Object.create(e)).wrapped=!0),this.elementProperties.set(t,e),!e.noAccessor){let r=Symbol(),i=this.getPropertyDescriptor(t,r,e);i!==void 0&&mr(this.prototype,t,i)}}static getPropertyDescriptor(t,e,r){let{get:i,set:n}=ur(this.prototype,t)??{get(){return this[e]},set(o){this[e]=o}};return{get:i,set(o){let c=i?.call(this);n?.call(this,o),this.requestUpdate(t,c,r)},configurable:!0,enumerable:!0}}static getPropertyOptions(t){return this.elementProperties.get(t)??ze}static _$Ei(){if(this.hasOwnProperty(vt("elementProperties")))return;let t=br(this);t.finalize(),t.l!==void 0&&(this.l=[...t.l]),this.elementProperties=new Map(t.elementProperties)}static finalize(){if(this.hasOwnProperty(vt("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(vt("properties"))){let e=this.properties,r=[...gr(e),...fr(e)];for(let i of r)this.createProperty(i,e[i])}let t=this[Symbol.metadata];if(t!==null){let e=litPropertyMetadata.get(t);if(e!==void 0)for(let[r,i]of e)this.elementProperties.set(r,i)}this._$Eh=new Map;for(let[e,r]of this.elementProperties){let i=this._$Eu(e,r);i!==void 0&&this._$Eh.set(i,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(t){let e=[];if(Array.isArray(t)){let r=new Set(t.flat(1/0).reverse());for(let i of r)e.unshift(ce(i))}else t!==void 0&&e.push(ce(t));return e}static _$Eu(t,e){let r=e.attribute;return r===!1?void 0:typeof r=="string"?r:typeof t=="string"?t.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(t=>this.enableUpdating=t),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(t=>t(this))}addController(t){(this._$EO??=new Set).add(t),this.renderRoot!==void 0&&this.isConnected&&t.hostConnected?.()}removeController(t){this._$EO?.delete(t)}_$E_(){let t=new Map,e=this.constructor.elementProperties;for(let r of e.keys())this.hasOwnProperty(r)&&(t.set(r,this[r]),delete this[r]);t.size>0&&(this._$Ep=t)}createRenderRoot(){let t=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return Ce(t,this.constructor.elementStyles),t}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(t=>t.hostConnected?.())}enableUpdating(t){}disconnectedCallback(){this._$EO?.forEach(t=>t.hostDisconnected?.())}attributeChangedCallback(t,e,r){this._$AK(t,r)}_$ET(t,e){let r=this.constructor.elementProperties.get(t),i=this.constructor._$Eu(t,r);if(i!==void 0&&r.reflect===!0){let n=(r.converter?.toAttribute!==void 0?r.converter:yt).toAttribute(e,r.type);this._$Em=t,n==null?this.removeAttribute(i):this.setAttribute(i,n),this._$Em=null}}_$AK(t,e){let r=this.constructor,i=r._$Eh.get(t);if(i!==void 0&&this._$Em!==i){let n=r.getPropertyOptions(i),o=typeof n.converter=="function"?{fromAttribute:n.converter}:n.converter?.fromAttribute!==void 0?n.converter:yt;this._$Em=i;let c=o.fromAttribute(e,n.type);this[i]=c??this._$Ej?.get(i)??c,this._$Em=null}}requestUpdate(t,e,r,i=!1,n){if(t!==void 0){let o=this.constructor;if(i===!1&&(n=this[t]),r??=o.getPropertyOptions(t),!((r.hasChanged??Mt)(n,e)||r.useDefault&&r.reflect&&n===this._$Ej?.get(t)&&!this.hasAttribute(o._$Eu(t,r))))return;this.C(t,e,r)}this.isUpdatePending===!1&&(this._$ES=this._$EP())}C(t,e,{useDefault:r,reflect:i,wrapped:n},o){r&&!(this._$Ej??=new Map).has(t)&&(this._$Ej.set(t,o??e??this[t]),n!==!0||o!==void 0)||(this._$AL.has(t)||(this.hasUpdated||r||(e=void 0),this._$AL.set(t,e)),i===!0&&this._$Em!==t&&(this._$Eq??=new Set).add(t))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let t=this.scheduleUpdate();return t!=null&&await t,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[i,n]of this._$Ep)this[i]=n;this._$Ep=void 0}let r=this.constructor.elementProperties;if(r.size>0)for(let[i,n]of r){let{wrapped:o}=n,c=this[i];o!==!0||this._$AL.has(i)||c===void 0||this.C(i,void 0,n,c)}}let t=!1,e=this._$AL;try{t=this.shouldUpdate(e),t?(this.willUpdate(e),this._$EO?.forEach(r=>r.hostUpdate?.()),this.update(e)):this._$EM()}catch(r){throw t=!1,this._$EM(),r}t&&this._$AE(e)}willUpdate(t){}_$AE(t){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(t)),this.updated(t)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(t){return!0}update(t){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(t){}firstUpdated(t){}};H.elementStyles=[],H.shadowRootOptions={mode:"open"},H[vt("elementProperties")]=new Map,H[vt("finalized")]=new Map,yr?.({ReactiveElement:H}),(Lt.reactiveElementVersions??=[]).push("2.1.2");var pe=globalThis,Pe=s=>s,Bt=pe.trustedTypes,Le=Bt?Bt.createPolicy("lit-html",{createHTML:s=>s}):void 0,he="$lit$",O=`lit$${Math.random().toFixed(9).slice(2)}$`,me="?"+O,xr=`<${me}>`,J=document,$t=()=>J.createComment(""),wt=s=>s===null||typeof s!="object"&&typeof s!="function",ue=Array.isArray,Ne=s=>ue(s)||typeof s?.[Symbol.iterator]=="function",de=`[ 	
\f\r]`,xt=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,Me=/-->/g,Be=/>/g,Z=RegExp(`>|${de}(?:([^\\s"'>=/]+)(${de}*=${de}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`,"g"),He=/'/g,Oe=/"/g,Ve=/^(?:script|style|textarea|title)$/i,ge=s=>(t,...e)=>({_$litType$:s,strings:t,values:e}),a=ge(1),at=ge(2),jr=ge(3),E=Symbol.for("lit-noChange"),d=Symbol.for("lit-nothing"),Ue=new WeakMap,X=J.createTreeWalker(J,129);function Fe(s,t){if(!ue(s)||!s.hasOwnProperty("raw"))throw Error("invalid template strings array");return Le!==void 0?Le.createHTML(t):t}var We=(s,t)=>{let e=s.length-1,r=[],i,n=t===2?"<svg>":t===3?"<math>":"",o=xt;for(let c=0;c<e;c++){let l=s[c],p,g,m=-1,b=0;for(;b<l.length&&(o.lastIndex=b,g=o.exec(l),g!==null);)b=o.lastIndex,o===xt?g[1]==="!--"?o=Me:g[1]!==void 0?o=Be:g[2]!==void 0?(Ve.test(g[2])&&(i=RegExp("</"+g[2],"g")),o=Z):g[3]!==void 0&&(o=Z):o===Z?g[0]===">"?(o=i??xt,m=-1):g[1]===void 0?m=-2:(m=o.lastIndex-g[2].length,p=g[1],o=g[3]===void 0?Z:g[3]==='"'?Oe:He):o===Oe||o===He?o=Z:o===Me||o===Be?o=xt:(o=Z,i=void 0);let A=o===Z&&s[c+1].startsWith("/>")?" ":"";n+=o===xt?l+xr:m>=0?(r.push(p),l.slice(0,m)+he+l.slice(m)+O+A):l+O+(m===-2?c:A)}return[Fe(s,n+(s[e]||"<?>")+(t===2?"</svg>":t===3?"</math>":"")),r]},_t=class s{constructor({strings:t,_$litType$:e},r){let i;this.parts=[];let n=0,o=0,c=t.length-1,l=this.parts,[p,g]=We(t,e);if(this.el=s.createElement(p,r),X.currentNode=this.el.content,e===2||e===3){let m=this.el.content.firstChild;m.replaceWith(...m.childNodes)}for(;(i=X.nextNode())!==null&&l.length<c;){if(i.nodeType===1){if(i.hasAttributes())for(let m of i.getAttributeNames())if(m.endsWith(he)){let b=g[o++],A=i.getAttribute(m).split(O),L=/([.?@])?(.*)/.exec(b);l.push({type:1,index:n,name:L[2],strings:A,ctor:L[1]==="."?Ot:L[1]==="?"?Ut:L[1]==="@"?Nt:tt}),i.removeAttribute(m)}else m.startsWith(O)&&(l.push({type:6,index:n}),i.removeAttribute(m));if(Ve.test(i.tagName)){let m=i.textContent.split(O),b=m.length-1;if(b>0){i.textContent=Bt?Bt.emptyScript:"";for(let A=0;A<b;A++)i.append(m[A],$t()),X.nextNode(),l.push({type:2,index:++n});i.append(m[b],$t())}}}else if(i.nodeType===8)if(i.data===me)l.push({type:2,index:n});else{let m=-1;for(;(m=i.data.indexOf(O,m+1))!==-1;)l.push({type:7,index:n}),m+=O.length-1}n++}}static createElement(t,e){let r=J.createElement("template");return r.innerHTML=t,r}};function Q(s,t,e=s,r){if(t===E)return t;let i=r!==void 0?e._$Co?.[r]:e._$Cl,n=wt(t)?void 0:t._$litDirective$;return i?.constructor!==n&&(i?._$AO?.(!1),n===void 0?i=void 0:(i=new n(s),i._$AT(s,e,r)),r!==void 0?(e._$Co??=[])[r]=i:e._$Cl=i),i!==void 0&&(t=Q(s,i._$AS(s,t.values),i,r)),t}var Ht=class{constructor(t,e){this._$AV=[],this._$AN=void 0,this._$AD=t,this._$AM=e}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(t){let{el:{content:e},parts:r}=this._$AD,i=(t?.creationScope??J).importNode(e,!0);X.currentNode=i;let n=X.nextNode(),o=0,c=0,l=r[0];for(;l!==void 0;){if(o===l.index){let p;l.type===2?p=new ot(n,n.nextSibling,this,t):l.type===1?p=new l.ctor(n,l.name,l.strings,this,t):l.type===6&&(p=new Vt(n,this,t)),this._$AV.push(p),l=r[++c]}o!==l?.index&&(n=X.nextNode(),o++)}return X.currentNode=J,i}p(t){let e=0;for(let r of this._$AV)r!==void 0&&(r.strings!==void 0?(r._$AI(t,r,e),e+=r.strings.length-2):r._$AI(t[e])),e++}},ot=class s{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(t,e,r,i){this.type=2,this._$AH=d,this._$AN=void 0,this._$AA=t,this._$AB=e,this._$AM=r,this.options=i,this._$Cv=i?.isConnected??!0}get parentNode(){let t=this._$AA.parentNode,e=this._$AM;return e!==void 0&&t?.nodeType===11&&(t=e.parentNode),t}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(t,e=this){t=Q(this,t,e),wt(t)?t===d||t==null||t===""?(this._$AH!==d&&this._$AR(),this._$AH=d):t!==this._$AH&&t!==E&&this._(t):t._$litType$!==void 0?this.$(t):t.nodeType!==void 0?this.T(t):Ne(t)?this.k(t):this._(t)}O(t){return this._$AA.parentNode.insertBefore(t,this._$AB)}T(t){this._$AH!==t&&(this._$AR(),this._$AH=this.O(t))}_(t){this._$AH!==d&&wt(this._$AH)?this._$AA.nextSibling.data=t:this.T(J.createTextNode(t)),this._$AH=t}$(t){let{values:e,_$litType$:r}=t,i=typeof r=="number"?this._$AC(t):(r.el===void 0&&(r.el=_t.createElement(Fe(r.h,r.h[0]),this.options)),r);if(this._$AH?._$AD===i)this._$AH.p(e);else{let n=new Ht(i,this),o=n.u(this.options);n.p(e),this.T(o),this._$AH=n}}_$AC(t){let e=Ue.get(t.strings);return e===void 0&&Ue.set(t.strings,e=new _t(t)),e}k(t){ue(this._$AH)||(this._$AH=[],this._$AR());let e=this._$AH,r,i=0;for(let n of t)i===e.length?e.push(r=new s(this.O($t()),this.O($t()),this,this.options)):r=e[i],r._$AI(n),i++;i<e.length&&(this._$AR(r&&r._$AB.nextSibling,i),e.length=i)}_$AR(t=this._$AA.nextSibling,e){for(this._$AP?.(!1,!0,e);t!==this._$AB;){let r=Pe(t).nextSibling;Pe(t).remove(),t=r}}setConnected(t){this._$AM===void 0&&(this._$Cv=t,this._$AP?.(t))}},tt=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(t,e,r,i,n){this.type=1,this._$AH=d,this._$AN=void 0,this.element=t,this.name=e,this._$AM=i,this.options=n,r.length>2||r[0]!==""||r[1]!==""?(this._$AH=Array(r.length-1).fill(new String),this.strings=r):this._$AH=d}_$AI(t,e=this,r,i){let n=this.strings,o=!1;if(n===void 0)t=Q(this,t,e,0),o=!wt(t)||t!==this._$AH&&t!==E,o&&(this._$AH=t);else{let c=t,l,p;for(t=n[0],l=0;l<n.length-1;l++)p=Q(this,c[r+l],e,l),p===E&&(p=this._$AH[l]),o||=!wt(p)||p!==this._$AH[l],p===d?t=d:t!==d&&(t+=(p??"")+n[l+1]),this._$AH[l]=p}o&&!i&&this.j(t)}j(t){t===d?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,t??"")}},Ot=class extends tt{constructor(){super(...arguments),this.type=3}j(t){this.element[this.name]=t===d?void 0:t}},Ut=class extends tt{constructor(){super(...arguments),this.type=4}j(t){this.element.toggleAttribute(this.name,!!t&&t!==d)}},Nt=class extends tt{constructor(t,e,r,i,n){super(t,e,r,i,n),this.type=5}_$AI(t,e=this){if((t=Q(this,t,e,0)??d)===E)return;let r=this._$AH,i=t===d&&r!==d||t.capture!==r.capture||t.once!==r.once||t.passive!==r.passive,n=t!==d&&(r===d||i);i&&this.element.removeEventListener(this.name,this,r),n&&this.element.addEventListener(this.name,this,t),this._$AH=t}handleEvent(t){typeof this._$AH=="function"?this._$AH.call(this.options?.host??this.element,t):this._$AH.handleEvent(t)}},Vt=class{constructor(t,e,r){this.element=t,this.type=6,this._$AN=void 0,this._$AM=e,this.options=r}get _$AU(){return this._$AM._$AU}_$AI(t){Q(this,t)}},je={M:he,P:O,A:me,C:1,L:We,R:Ht,D:Ne,V:Q,I:ot,H:tt,N:Ut,U:Nt,B:Ot,F:Vt},$r=pe.litHtmlPolyfillSupport;$r?.(_t,ot),(pe.litHtmlVersions??=[]).push("3.3.3");var Ie=(s,t,e)=>{let r=e?.renderBefore??t,i=r._$litPart$;if(i===void 0){let n=e?.renderBefore??null;r._$litPart$=i=new ot(t.insertBefore($t(),n),n,void 0,e??{})}return i._$AI(s),i};var fe=globalThis,M=class extends H{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let t=super.createRenderRoot();return this.renderOptions.renderBefore??=t.firstChild,t}update(t){let e=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(t),this._$Do=Ie(e,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return E}};M._$litElement$=!0,M.finalized=!0,fe.litElementHydrateSupport?.({LitElement:M});var wr=fe.litElementPolyfillSupport;wr?.({LitElement:M});(fe.litElementVersions??=[]).push("4.2.2");var _r={attribute:!0,type:String,converter:yt,reflect:!1,hasChanged:Mt},kr=(s=_r,t,e)=>{let{kind:r,metadata:i}=e,n=globalThis.litPropertyMetadata.get(i);if(n===void 0&&globalThis.litPropertyMetadata.set(i,n=new Map),r==="setter"&&((s=Object.create(s)).wrapped=!0),n.set(e.name,s),r==="accessor"){let{name:o}=e;return{set(c){let l=t.get.call(this);t.set.call(this,c),this.requestUpdate(o,l,s,!0,c)},init(c){return c!==void 0&&this.C(o,void 0,s,c),c}}}if(r==="setter"){let{name:o}=e;return function(c){let l=this[o];t.call(this,c),this.requestUpdate(o,l,s,!0,c)}}throw Error("Unsupported decorator location: "+r)};function C(s){return(t,e)=>typeof e=="object"?kr(s,t,e):((r,i,n)=>{let o=i.hasOwnProperty(n);return i.constructor.createProperty(n,r),o?Object.getOwnPropertyDescriptor(i,n):void 0})(s,t,e)}function D(s){return C({...s,state:!0,attribute:!1})}var U={ATTRIBUTE:1,CHILD:2,PROPERTY:3,BOOLEAN_ATTRIBUTE:4,EVENT:5,ELEMENT:6},lt=s=>(...t)=>({_$litDirective$:s,values:t}),j=class{constructor(t){}get _$AU(){return this._$AM._$AU}_$AT(t,e,r){this._$Ct=t,this._$AM=e,this._$Ci=r}_$AS(t,e){return this.update(t,e)}update(t,e){return this.render(...e)}};var v=lt(class extends j{constructor(s){if(super(s),s.type!==U.ATTRIBUTE||s.name!=="class"||s.strings?.length>2)throw Error("`classMap()` can only be used in the `class` attribute and must be the only part in the attribute.")}render(s){return" "+Object.keys(s).filter(t=>s[t]).join(" ")+" "}update(s,[t]){if(this.st===void 0){this.st=new Set,s.strings!==void 0&&(this.nt=new Set(s.strings.join(" ").split(/\s/).filter(r=>r!=="")));for(let r in t)t[r]&&!this.nt?.has(r)&&this.st.add(r);return this.render(t)}let e=s.element.classList;for(let r of this.st)r in t||(e.remove(r),this.st.delete(r));for(let r in t){let i=!!t[r];i===this.st.has(r)||this.nt?.has(r)||(i?(e.add(r),this.st.add(r)):(e.remove(r),this.st.delete(r)))}return E}});var kt=["mon","tue","wed","thu","fri","sat","sun"],qe={mon:"Mo",tue:"Di",wed:"Mi",thu:"Do",fri:"Fr",sat:"Sa",sun:"So"},St={mon:"Montag",tue:"Dienstag",wed:"Mittwoch",thu:"Donnerstag",fri:"Freitag",sat:"Samstag",sun:"Sonntag"},et=["comfort","eco"],S={comfort:"Komfort",eco:"Eco"},Wt="#2B8CBE",Ke="#9AA1AD",h=s=>s!=null&&s!=="",u=(s,t=1)=>Number(s).toLocaleString("de-DE",{minimumFractionDigits:t===0?0:1,maximumFractionDigits:t}),z=s=>h(s)?`${u(s)}°`:"–",y=(s,t,e)=>Math.min(e,Math.max(t,s)),ct=(s,t=14)=>`color-mix(in srgb, ${s} ${t}%, var(--card-background-color, #fff))`,be=s=>s<60?`${s} s`:s%60?`${Math.floor(s/60)}:${String(s%60).padStart(2,"0")} min`:`${s/60} min`,jt=s=>s>=60?`${Math.floor(s/60)} h ${String(s%60).padStart(2,"0")} min`:`${s} min`,dt=s=>s?Math.max(0,Math.round((Date.now()-new Date(s).getTime())/6e4)):0,rt=s=>{if(!s)return"";let t=new Date(s),e=t.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"}),r=new Date;return t.toDateString()===r.toDateString()?e:(r.setDate(r.getDate()+1),t.toDateString()===r.toDateString()?`morgen ${e}`:`${t.toLocaleDateString("de-DE",{weekday:"short"})} ${e}`)},I=(s,t)=>{let e=s?.message;return typeof e=="string"&&e?e:t};var It=class{constructor(t,e,r){this.onData=e;this.onError=r;this.connected=!1;t.addController(this)}setHass(t){this.hass=t,this.open()}hostConnected(){this.connected=!0,this.open()}hostDisconnected(){this.connected=!1;let t=this.current;this.current=void 0,t?.stop?.then(e=>e()).catch(()=>{})}open(){if(!this.hass||!this.connected||this.current)return;let t={};this.current=t,t.stop=this.hass.connection.subscribeMessage(e=>{this.current===t&&this.onData(e)},{type:"heating_manager/subscribe"}),t.stop.catch(e=>{this.current===t&&this.onError(I(e,"Heizung ist nicht erreichbar"))})}};var{I:Vi}=je;var Ge=s=>s.strings===void 0;var Sr={},qt=(s,t=Sr)=>s._$AH=t;var Ye=lt(class extends j{constructor(s){if(super(s),s.type!==U.PROPERTY&&s.type!==U.ATTRIBUTE&&s.type!==U.BOOLEAN_ATTRIBUTE)throw Error("The `live` directive is not allowed on child or event bindings");if(!Ge(s))throw Error("`live` bindings can only contain a single expression")}render(s){return s}update(s,[t]){if(t===E||t===d)return t;let e=s.element,r=s.name;if(s.type===U.PROPERTY){if(t===e[r])return E}else if(s.type===U.BOOLEAN_ATTRIBUTE){if(!!t===e.hasAttribute(r))return E}else if(s.type===U.ATTRIBUTE&&e.getAttribute(r)===t+"")return E;return qt(s),t}});var it={heat:{color:"#E8701E",label:"Heizt"},hold:{color:"#E8A33D",label:"Hält"},ok:{color:"#2F9E6E",label:"Erreicht"},wait:{color:"#6E7BB8",label:"Wartet"},slow:{color:"#C2410C",label:"Wird nicht warm",short:"Nicht warm"},air:{color:"#9AA1AD",label:"Fenster offen"},off:{color:"#9AA1AD",label:"Plan aus"},warn:{color:"#D93F3F",label:"Störung"}},ve=(s,t)=>h(t)?t:s.manual&&h(s.manual.target)?s.manual.target:s.target,pt=(s,t=ve(s))=>{if(s.problem)return"warn";if(!s.active)return"off";if(s.paused)return"air";if(s.underheat)return"slow";let e=h(s.current_temperature)&&h(t)&&s.current_temperature<t-.3;return h(s.valve)?s.valve>5?e?"heat":"hold":e?"wait":"ok":e?"heat":"ok"},Ze=(s,t)=>y(Math.round((Number(s)+.5*t)*2)/2,5,30);var N={comfort:"#E8701E",eco:"#2F9E6E"},Ar={thermostat:"Thermostat nicht erreichbar",temperature_sensor:"Raumfühler ohne Wert",battery:"Batterie schwach"},ye=(s,t)=>t==="battery"&&h(s.battery)?`Batterie ${u(s.battery,0)} %`:Ar[t]??t,Kt=(s,t)=>{let e=pt(s,t),r=e==="warn"?s.problems.map(i=>ye(s,i)).join(", "):"";return a`<span class="st"><span class="dot" style="background:${it[e].color}"></span>${r||it[e].label}</span>`},Xe=s=>{let t=(e,r)=>a`<span class="sc" style="background:${ct(e,16)};color:${e}">${r}</span>`;return s.reason==="vacation"?t(Wt,"Urlaub"):s.stage?t(N[s.stage],S[s.stage]):d},R=s=>a`<ha-icon icon="mdi:${s}"></ha-icon>`,B=(s,t,e)=>a`<button class="sw ${v({on:s})}" role="switch" aria-checked=${s?"true":"false"} aria-label=${t} @click=${e}><span></span></button>`,q=(s,t,e)=>a`<button class="pill sm ${v({on:s})}" aria-pressed=${s?"true":"false"} @click=${e}>${t}</button>`,V=(s,t,e="")=>a`<div class="row"><div><div>${s}</div>${e?a`<div class="muted small">${e}</div>`:d}</div>${t}</div>`,K=(s,t,e,r,i="")=>V(s,a`<span class="stepper"
      ><button class="round" aria-label="${s} verringern" @click=${()=>r(-1)}>${R("minus")}</button>
      <b>${t}${e?a` <small>${e}</small>`:d}</b>
      <button class="round" aria-label="${s} erhöhen" @click=${()=>r(1)}>${R("plus")}</button></span
    >`,i),T=(s,t,e,{empty:r="– keiner –",allowEmpty:i=!0,label:n=""}={})=>{let o=t??"",c=o&&!s.some(p=>p.entity_id===o),l=(p,g)=>a`<option value=${p} .selected=${Ye(p===o)}>${g}</option>`;return a`<select aria-label=${n||d} @change=${p=>e(p.target.value)}>
    ${i?l("",r):d}
    ${s.map(p=>l(p.entity_id,p.area?`${p.name} · ${p.area}`:p.name))}
    ${c?l(o,o):d}
  </select>`};var x=class extends M{connectedCallback(){super.connectedCallback(),this.store.attach(this),this.requestUpdate()}disconnectedCallback(){super.disconnectedCallback(),this.store.detach(this)}};k([C({attribute:!1})],x.prototype,"store",2);var _=w`
  :host { display: block; }
  ha-icon { --mdc-icon-size: 18px; }
  button { font: inherit; cursor: pointer; color: inherit; }
  button[disabled] { opacity: 0.4; cursor: default; }
  button:focus-visible, select:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .muted { color: var(--secondary-text-color); }
  .small { font-size: 12.5px; }
  .grow { flex: 1; }
  .empty { padding: 48px 16px; text-align: center; color: var(--secondary-text-color); }
  .card { background: var(--card-background-color, #fff); border: 1px solid var(--divider-color, #e6e8ec); border-radius: 16px; padding: 20px; box-sizing: border-box; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .st { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--secondary-text-color); white-space: nowrap; }
  .link { border: none; background: none; color: var(--primary-color); font-weight: 600; min-height: 40px; padding: 0 4px; white-space: nowrap; }
  .rh { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .rh h2 { margin: 0; font-size: 20px; font-weight: 600; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--divider-color, #eef0f3); font-size: 15px; }
  .row:first-of-type { border-top: none; }
  .wrap { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .btn { min-height: 40px; padding: 0 16px; border-radius: 12px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 600; }
  .btn.sm { min-height: 34px; padding: 0 12px; }
  .btn.primary { background: var(--primary-text-color); color: var(--card-background-color, #fff); border-color: var(--primary-text-color); }
  .btn.danger { color: var(--error-color, #d93f3f); border-color: color-mix(in srgb, #d93f3f 45%, var(--card-background-color, #fff)); }
  .icon { display: inline-grid; place-items: center; width: 40px; height: 40px; flex: none; border-radius: 50%; border: none; background: transparent; }
  .icon:hover { background: var(--secondary-background-color); }
  .add {
    display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 42px; border-radius: 12px;
    border: 1px dashed var(--divider-color, #c9ced6); background: transparent; color: var(--primary-color); font-weight: 600; margin: 6px 0;
  }
  .pill { display: inline-flex; align-items: center; gap: 8px; min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 500; }
  .pill.on { background: var(--primary-text-color); color: var(--card-background-color, #fff); border-color: var(--primary-text-color); }
  .pill.sm { min-height: 34px; padding: 0 12px; font-size: 13.5px; }
  .sw { position: relative; width: 50px; height: 30px; flex: none; border-radius: 999px; border: none; padding: 0; background: var(--disabled-text-color, #c9ced6); transition: background 0.2s; }
  .sw span { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); transition: left 0.2s; }
  .sw.on { background: #2f9e6e; }
  .sw.on span { left: 23px; }
  .stepper { display: flex; align-items: center; gap: 6px; flex: none; }
  .stepper b { min-width: 76px; text-align: center; font-variant-numeric: tabular-nums; }
  .stepper small { font-weight: 400; color: var(--secondary-text-color); }
  .round { width: 38px; height: 38px; border-radius: 12px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); display: grid; place-items: center; }
  select, .form input { font: inherit; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); color: var(--primary-text-color); max-width: 100%; min-width: 0; }
  .row select { width: auto; max-width: min(260px, 58%); }
  .time { width: 100px; flex: none; box-sizing: border-box; padding: 8px; border-radius: 10px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); color: var(--primary-text-color); font: inherit; }
  @media (prefers-reduced-motion: reduce) { .sw, .sw span { transition: none; } }
  @container (max-width: 640px) {
    .time { width: 84px; padding: 8px 4px; }
    .row select { width: 100%; }
    .row { flex-wrap: wrap; }
  }
`,Gt=w`
  h2 { margin: 0 0 4px; font-size: 16px; font-weight: 600; }
  .form { display: flex; flex-direction: column; gap: 12px; padding-top: 4px; }
  .form label, .lbl { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--secondary-text-color); }
  .form label select, .form label input { width: 100%; box-sizing: border-box; color: var(--primary-text-color); font-size: 14px; }
  .actions { display: flex; gap: 8px; justify-content: flex-end; align-items: center; margin-top: 12px; flex-wrap: wrap; }
  code { font-size: 12px; background: var(--secondary-background-color); padding: 1px 5px; border-radius: 5px; }
`;var Er=[["today","Heute"],["7","7 Tage"],["30","30 Tage"]],Je=s=>new Date(`${s}T12:00:00`),At=class extends x{constructor(){super(...arguments);this.span="today"}updated(){this.span!=="today"&&this.store.loadStats()}render(){let e=(this.store.data?.rooms??[]).filter(r=>h(r.valve_hours_today));return e.length?a`<section class="card">
      <div class="hh">
        <h2>Geheizt</h2>
        <span class="seg" role="group" aria-label="Zeitraum">${Er.map(([r,i])=>a`<button class=${v({on:r===this.span})} aria-pressed=${r===this.span?"true":"false"} @click=${()=>this.span=r}>${i}</button>`)}</span>
      </div>
      <p class="muted small">Stunden umgerechnet auf voll offenes Ventil – zum Vergleichen, keine Energiemessung</p>
      ${this.span==="today"?this.today(e):this.period(e,this.span)}
    </section>`:d}today(e){let r=Math.max(.5,...e.map(i=>i.valve_hours_today??0));return e.map(i=>{let n=i.heating_hours_today??0,o=n>0?`${u(n)} h offen${h(i.valve_avg_today)?` · Ø ${i.valve_avg_today} %`:""}`:"nicht geheizt";return this.row(i,i.valve_hours_today??0,r,o)})}period(e,r){let i=this.store.stats;if(!i)return a`<div class="empty">Lade Heizzeiten …</div>`;let{house:n,rooms:o}=i.periods[r];if(!n.days)return a`<div class="empty">Ab morgen steht hier die Heizzeit je Tag.</div>`;let c=Math.max(.5,...e.map(l=>o[l.id]?.hours??0));return a`${this.headline(n,r)}${this.chart(i,Number(r))}
      ${e.map(l=>{let p=o[l.id];return this.row(l,p?.hours??0,c,h(p?.change)?this.change(p.change):"")})}`}headline(e,r){let i=h(e.change)?a`<b>${this.change(e.change)}</b> als in den ${r} Tagen davor, um das Wetter bereinigt`:`Vergleich möglich, sobald zwei Zeiträume zu ${r} Tagen erfasst sind (Urlaubstage zählen nicht)`;return a`<div class="total"><span class="big">${u(e.hours)} h</span><span class="small muted">${i}</span></div>`}change(e){return Math.abs(e)<3?"etwa gleich viel":`${Math.abs(e)} % ${e>0?"mehr":"weniger"}`}chart(e,r){let i=e.days.slice(-r),n=Math.max(.5,...i.map(c=>c.hours??0)),o=r>7?5:1;return a`<div class="chart ${v({dense:r>7})}" role="list" aria-label="Heizzeit je Tag">
      ${i.map((c,l)=>{let p=(i.length-1-l)%o===0;return a`<div class="col" role="listitem" title=${this.describe(c)} aria-label=${this.describe(c)}>
          <span class="val">${r<=7&&h(c.hours)?u(c.hours):""}</span>
          <span class="track"><span class="fill ${v({vac:c.vacation})}" style="height:${(c.hours??0)/n*100}%"></span></span>
          <span class="day">${p?Je(c.date).toLocaleDateString("de-DE",r>7?{day:"numeric",month:"numeric"}:{weekday:"short"}):""}</span>
          <span class="out">${p&&h(c.outdoor)?`${u(c.outdoor,0)}°`:""}</span>
        </div>`})}
    </div>
    <p class="muted small legend">Unter den Tagen: mittlere Außentemperatur${i.some(c=>c.vacation)?a` · <i></i>Urlaub`:d}</p>`}describe(e){return`${Je(e.date).toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"long"})}: ${h(e.hours)?`${u(e.hours)} Stunden`:"nicht erfasst"}${h(e.outdoor)?`, außen ${u(e.outdoor)} °C`:""}${e.vacation?", Urlaub":""}`}row(e,r,i,n){return a`<button class="hrow" aria-label="${e.name}: ${u(r)} Stunden voll offen${n?`, ${n}`:""}" @click=${()=>this.store.openRoom(e.id)}>
      <span class="hn">${e.name}</span>
      <span class="hb"><span style="width:${Math.round(100*r/i)}%"></span></span>
      <span class="hv"><b>${u(r)} h</b><span class="muted small">${n}</span></span>
    </button>`}};At.styles=[_,w`
      :host { margin-top: 16px; }
      .card { padding: 16px 20px; }
      .hh { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
      h2 { margin: 0; font-size: 16px; font-weight: 600; }
      p { margin: 4px 0 8px; }
      .seg { display: flex; gap: 3px; padding: 3px; border-radius: 10px; background: var(--secondary-background-color, #e9ebef); }
      .seg button { min-height: 34px; padding: 0 12px; border: none; border-radius: 8px; background: transparent; color: var(--secondary-text-color); font-size: 13.5px; font-weight: 600; }
      .seg button.on { background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
      .total { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin: 12px 0; }
      .total b { color: var(--primary-text-color); }
      .big { font-size: 30px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
      .chart { display: flex; gap: 8px; }
      .chart.dense { gap: 2px; }
      .col { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; font-size: 12px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
      .val { height: 18px; color: var(--primary-text-color); }
      .dense .val { height: 0; }
      .track { width: 100%; max-width: 44px; height: 110px; display: flex; align-items: flex-end; border-bottom: 1px solid var(--divider-color, #dadde3); }
      .fill { width: 100%; background: #e8701e; border-radius: 4px 4px 0 0; }
      .dense .fill { border-radius: 2px 2px 0 0; }
      .fill.vac, .legend i { background: #9aa1ad; }
      .day { height: 18px; margin-top: 4px; white-space: nowrap; }
      .out { height: 16px; white-space: nowrap; }
      .legend { margin-bottom: 12px; }
      .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 4px; }
      .hrow {
        all: unset; box-sizing: border-box; cursor: pointer; display: grid; grid-template-columns: 130px 1fr 210px; align-items: center;
        gap: 14px; width: 100%; padding: 8px 6px; border-radius: 10px;
      }
      .hrow:hover { background: var(--secondary-background-color, #f4f5f7); }
      .hrow:focus-visible { outline: 2px solid var(--primary-color, #3d7bea); }
      .hn { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .hb { display: block; height: 10px; border-radius: 5px; background: var(--divider-color, #eef0f3); overflow: hidden; }
      .hb span { display: block; height: 10px; border-radius: 5px; background: #e8701e; }
      .hv { display: flex; align-items: baseline; gap: 8px; white-space: nowrap; }
      .hv b { min-width: 52px; text-align: right; font-variant-numeric: tabular-nums; }
      @container (max-width: 640px) {
        .hrow { grid-template-columns: 1fr auto; grid-template-areas: "n v" "b b"; gap: 6px 10px; padding: 8px 4px; }
        .hn { grid-area: n; }
        .hv { grid-area: v; }
        .hb { grid-area: b; }
        .hv b { min-width: 0; }
      }
    `],k([D()],At.prototype,"span",2);$("heating-manager-heat-history",At);var Yt=class extends x{render(){let t=this.store.data?.rooms??[];return a`<div class="tiles">${t.map(e=>this.tile(e))}</div><heating-manager-heat-history .store=${this.store}></heating-manager-heat-history>`}tile(t){let e=this.store.target(t),r=h(t.current_temperature)?u(t.current_temperature):"–",i=`${t.name}: ${r} Grad, Soll ${h(e)?u(e):"–"}, ${it[pt(t,e)].label}`;return a`<button class="tile" aria-label=${i} @click=${()=>this.store.openRoom(t.id)}>
      <span class="th"><span class="tn">${t.name}</span>${Kt(t,e)}</span>
      <span class="tv"><span class="ti">${r}°</span><span class="ts">Soll <b>${z(e)}</b></span></span>
      ${h(t.valve)?a`<span class="vr"><span class="vb"><span style="width:${y(t.valve,0,100)}%"></span></span><span class="vl">Ventil ${u(y(t.valve,0,100),0)} %</span></span>`:d}
      <span class="tf">${Xe(t)}<span class="tn2">${this.next(t)}</span></span>
      <span class="tb">${this.badges(t)}</span>
    </button>`}next(t){if(!t.next_change)return"";let e=rt(t.next_change);return`${t.next_stage?S[t.next_stage]:""} ${/^\d/.test(e)?"ab ":""}${e}`}badges(t){let e=(r,i)=>a`<span class="bd" style="background:${ct(i)};color:${i}">${r}</span>`;return[t.manual?e(`Manuell ${z(t.manual.target)}`,"#6A4BC4"):d,t.paused?e(`Pause seit ${dt(t.window_open_since)} min`,"#5E6470"):t.window_alert?e("Fenster schließen","#C25A12"):d,t.mold_risk?e("Schimmelgefahr","#B23A0A"):d,t.humidity_alert&&!t.paused?e("Lüften lohnt sich","#2D6BDA"):d,t.underheat?e(`Seit ${jt(dt(t.underheat_since))} unter Soll`,"#B23A0A"):d,t.problem?t.problems.map(r=>e(ye(t,r),"#D93F3F")):d]}};Yt.styles=[_,w`
      .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
      .tile {
        display: flex; flex-direction: column; gap: 10px; text-align: left; padding: 18px; min-height: 190px; border-radius: 16px;
        border: 1px solid var(--divider-color, #e6e8ec); background: var(--card-background-color, #fff); transition: border-color 0.15s, box-shadow 0.15s;
      }
      .tile:hover { border-color: var(--primary-color, #03a9f4); box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06); }
      .th, .tf { display: flex; justify-content: space-between; align-items: center; gap: 8px; width: 100%; }
      .tn { font-size: 16px; font-weight: 600; }
      .tv { display: flex; align-items: baseline; gap: 10px; }
      .ti { font-size: 44px; font-weight: 600; letter-spacing: -0.02em; line-height: 1; font-variant-numeric: tabular-nums; }
      .ts { font-size: 14px; color: var(--secondary-text-color); white-space: nowrap; }
      .ts b { color: var(--primary-text-color); }
      .vr { display: flex; align-items: center; gap: 10px; width: 100%; }
      .vb { display: block; flex: 1; height: 6px; border-radius: 3px; background: var(--divider-color, #eef0f3); overflow: hidden; }
      .vb span { display: block; height: 6px; background: #3d7bea; }
      .vl { font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; }
      .tf { font-size: 13px; color: var(--secondary-text-color); }
      .tn2 { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .tb { display: flex; flex-wrap: wrap; gap: 6px; min-height: 22px; }
      .sc { font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }
      .bd { font-size: 12px; padding: 3px 9px; border-radius: 999px; }
      @media (prefers-reduced-motion: reduce) { .tile { transition: none; } }
      @container (max-width: 640px) {
        .tiles { grid-template-columns: 1fr; }
        .tile { min-height: 0; }
      }
    `];$("heating-manager-overview",Yt);var Rr=300*1e3,Tr=24*36e5,Zt=class{constructor(t){this.entries=new Map;this.changed=t}get(t){return this.entries.get(t)}clear(){this.entries.clear(),this.changed()}async ensure(t,e){let r=this.entries.get(e.id);if(r&&(r.loading||Date.now()-r.at<Rr))return;this.entries.set(e.id,{...r,at:Date.now(),loading:!0});let i=Date.now(),n=i-Tr,o;try{let c=await t.callWS({type:"history/history_during_period",start_time:new Date(n).toISOString(),end_time:new Date(i).toISOString(),entity_ids:[e.climate,e.temperature_entity,e.valve_entity].filter(Boolean),minimal_response:!1,no_attributes:!1,significant_changes_only:!1});o={at:Date.now(),loading:!1,start:n,end:i,raw:c??{}}}catch(c){o={at:Date.now(),loading:!1,error:I(c,"Verlauf nicht verfügbar")}}this.entries.set(e.id,o),this.changed()}},xe=s=>s==null||s===""||Number.isNaN(Number(s))?null:Number(s),Cr=s=>({s:s.s??s.state,a:s.a??s.attributes??{},t:s.lu!=null?s.lu*1e3:s.lc!=null?s.lc*1e3:Date.parse(s.last_updated??s.last_changed??"")}),Qe=(s,t)=>{let e=o=>(o&&t[o]||[]).map(Cr).filter(c=>!Number.isNaN(c.t)),r=o=>e(o).map(c=>({t:c.t,v:xe(c.s)})),i={},n=e(s.climate).map(o=>(Object.keys(o.a).length&&(i=o.a),{t:o.t,s:o.s,target:o.s==="heat"?xe(i.temperature):null,current:xe(i.current_temperature)}));return{current:s.temperature_entity?r(s.temperature_entity):n.map(o=>({t:o.t,v:o.current})),target:n.map(o=>({t:o.t,v:o.target})),off:n.map(o=>({t:o.t,v:o.s==="off"?1:null})),valve:r(s.valve_entity)}},Xt=(s,{t0:t,t1:e,x:r},i,n)=>{let o=(b,A)=>`${r(b).toFixed(1)},${i(A).toFixed(1)}`,c=s.at(-1),l=c?[...s,{t:e,v:c.v}]:[],p="",g=!1,m;for(let b of l){if(b.t<t){m=b;continue}m&&m.v!==null&&b.t>t&&!g&&(p+=`M${o(t,m.v)}`,g=!0),b.v===null?(g&&n&&m&&m.v!==null&&(p+=`L${o(b.t,m.v)}`),g=!1):g?(n&&m&&m.v!==null&&(p+=`L${o(b.t,m.v)}`),p+=`L${o(b.t,b.v)}`):(p+=`M${o(b.t,b.v)}`,g=!0),m=b}return p},tr=(s,t)=>s.split("M").filter(Boolean).map(e=>{let r=e.split("L"),i=r[0].split(",")[0],n=r[r.length-1].split(",")[0];return`M${i},${t}L${e}L${n},${t}Z`}).join("");var Dr=6*36e5,zr=[0,25,50,75,100],Et=class extends x{constructor(){super(...arguments);this.width=0;this.observer=new ResizeObserver(([e])=>this.width=Math.round(e.contentRect.width))}connectedCallback(){super.connectedCallback(),this.observer.observe(this)}disconnectedCallback(){super.disconnectedCallback(),this.observer.disconnect()}updated(e){super.updated(e);let{room:r,hass:i}=this.store;r&&i&&this.store.history.ensure(i,r)}render(){let e=this.store.room;if(!e)return d;let r=this.store.history.get(e.id);return r?.raw?this.width?this.chart(e,r):d:r?.error&&!r.loading?this.message(r.error,a`<button class="link" @click=${()=>this.store.history.clear()}>Neu laden</button>`):this.message("Lade Verlauf …")}message(e,r=d){return a`<div class="rh"><h2>Verlauf · 24 Stunden</h2>${r}</div><div class="muted small hl">${e}</div>`}chart(e,{raw:r={},start:i=0,end:n=0}){let{current:o,target:c,off:l,valve:p}=Qe(e,r),g=[...o,...c].map(f=>f.v).filter(h);if(!g.length)return this.message("Keine Werte aufgezeichnet.");let m=y(this.width,300,1600),b=m<500?190:230,[A,L,ut,W]=[34,m-(e.valve_entity?42:8),10,b-24],G=Math.floor((Math.min(...g)-.5)*2)/2,gt=Math.ceil((Math.max(...g)+.5)*2)/2;gt-G<3&&(G=Math.floor(((gt+G)/2-1.5)*2)/2,gt=G+3);let Y=f=>A+(y(f,i,n)-i)/(n-i)*(L-A),ft=f=>W-(f-G)/(gt-G)*(W-ut),Dt=f=>W-y(f,0,100)/100*(W-ut),ae={t0:i,t1:n,x:Y},ke=this.pauses(l,i,n),Se=tr(Xt(p,ae,Dt,!0),W),Ae=o.findLast(f=>f.v!==null)?.v;return a`<div class="rh"><h2>Verlauf · 24 Stunden</h2>
        <span class="hleg"><span><i style="background:#E8701E"></i>Ist</span><span><i class="dash"></i>Soll</span
          >${e.valve_entity?a`<span><i style="background:${ct("#3D7BEA",45)}"></i>Ventil</span>`:d}${ke.length?a`<span><i style="background:var(--divider-color,#e5e5e5)"></i>Fensterpause</span>`:d}</span></div>
      <svg viewBox="0 0 ${m} ${b}" role="img" aria-label="Verlauf ${e.name}: Ist ${h(Ae)?u(Ae):"–"} Grad">
        ${ke.map(([f,cr])=>at`<rect x=${Y(f).toFixed(1)} y=${ut} width=${Math.max(1,Y(cr)-Y(f)).toFixed(1)} height=${W-ut} class="hoff"></rect>`)}
        ${this.degrees(G,gt).map(f=>at`<line x1=${A} x2=${L} y1=${ft(f).toFixed(1)} y2=${ft(f).toFixed(1)} class="hg"></line>
          <text x=${A-6} y=${(ft(f)+3.5).toFixed(1)} class="hy" text-anchor="end">${f}°</text>`)}
        ${this.hours(i,n).map(f=>at`<line x1=${Y(f).toFixed(1)} x2=${Y(f).toFixed(1)} y1=${ut} y2=${W} class="hg"></line>
          <text x=${Y(f).toFixed(1)} y=${W+17} class="hy" text-anchor="middle">${String(new Date(f).getHours()).padStart(2,"0")}:00</text>`)}
        ${Se?at`<path d=${Se} class="hvalve"></path>`:d}
        <path d=${Xt(c,ae,ft,!0)} class="hsoll"></path>
        <path d=${Xt(o,ae,ft,!1)} class="hist-line"></path>
        ${e.valve_entity?zr.map(f=>at`<line x1=${L} x2=${L+4} y1=${Dt(f).toFixed(1)} y2=${Dt(f).toFixed(1)} class="hg"></line>
              <text x=${L+7} y=${(Dt(f)+3.5).toFixed(1)} class="hy">${f} %</text>`):d}
      </svg>`}pauses(e,r,i){return e.map((n,o)=>n.v===null?void 0:[n.t,e[o+1]?.t??i]).filter(n=>!!n&&n[1]>r)}degrees(e,r){let i=[];for(let n=Math.ceil(e);n<=r;n+=r-e>6?2:1)i.push(n);return i}hours(e,r){let i=new Date(e);i.setMinutes(0,0,0),i.setHours(Math.ceil((i.getHours()+1)/6)*6);let n=[];for(let o=i.getTime();o<r;o+=Dr)n.push(o);return n}};Et.styles=[_,w`
      .rh h2 { font-size: 16px; }
      .hl { padding: 24px 0; }
      svg { width: 100%; height: auto; display: block; margin-top: 8px; overflow: visible; }
      .hg { stroke: var(--divider-color, #e5e5e5); stroke-width: 1; }
      .hy { font-size: 11px; fill: var(--secondary-text-color); }
      .hoff { fill: var(--divider-color, #e5e5e5); opacity: 0.55; }
      .hvalve { fill: color-mix(in srgb, #3d7bea 22%, transparent); stroke: none; }
      .hsoll { fill: none; stroke: var(--primary-text-color); stroke-width: 1.6; stroke-dasharray: 5 4; }
      .hist-line { fill: none; stroke: #e8701e; stroke-width: 2.4; stroke-linejoin: round; }
      .hleg { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12.5px; color: var(--secondary-text-color); }
      .hleg span { display: inline-flex; align-items: center; gap: 6px; }
      .hleg i { width: 14px; height: 4px; border-radius: 2px; display: inline-block; }
      .hleg i.dash { background: repeating-linear-gradient(90deg, var(--primary-text-color) 0 5px, transparent 5px 8px); }
    `],k([D()],Et.prototype,"width",2);$("heating-manager-history",Et);var er=(s={})=>({name:s.name??"",slug:s.slug??"",climate_entity:s.climate_entity??"",window_entities:[...s.window_entities??[]],temperature_entity:s.temperature_entity??"",humidity_entity:s.humidity_entity??"",offset_entity:s.offset_entity??"",school_holidays_weekend:!!s.school_holidays_weekend}),st=class extends x{constructor(){super(...arguments);this.form=er();this.dirty=!1}willUpdate(e){e.has("room")&&(!this.hasUpdated||e.get("room")?.id!==this.room?.id)&&this.reset()}reset(){this.form=er(this.room?.data),this.dirty=!1}change(e){this.form={...this.form,...e},this.dirty=!0}render(){let e=this.store.cfg?.candidates;if(!e)return d;let r=this.form,i=this.room,n=e.climate.find(l=>l.entity_id===r.climate_entity)?.area_id,o=[...e.window].sort((l,p)=>+(p.area_id===n)-+(l.area_id===n)),c=(l,p)=>a`<input .value=${r[l]} placeholder=${p} @input=${g=>this.change({[l]:g.target.value})}>`;return a`${i?d:a`<h2>Raum hinzufügen</h2>`}
      <div class="form">
        <label>Thermostat${T(e.climate,r.climate_entity,l=>this.pickClimate(l),{empty:"– auswählen –"})}</label>
        <label>Name${c("name",e.suggest[r.climate_entity]?.name||"z. B. Wohnzimmer")}</label>
        ${i?a`<div class="muted small">Kennung <code>${r.slug}</code> → <code>sensor.heating_manager_${r.slug}_stage</code></div>`:a`<label>Kennung für Entity-IDs (englisch)${c("slug","z. B. living_room")}</label>`}
        <div class="lbl">Fensterkontakte</div>
        <div class="wrap">
          ${o.length?o.map(l=>q(r.window_entities.includes(l.entity_id),l.area?`${l.name} · ${l.area}`:l.name,()=>this.toggleWindow(l.entity_id))):a`<span class="muted small">Keine Fensterkontakte gefunden</span>`}
        </div>
        <label>Temperaturfühler (Anzeige)${T(e.temperature,r.temperature_entity,l=>this.change({temperature_entity:l}))}</label>
        <label>Feuchtefühler (Anzeige)${T(e.humidity,r.humidity_entity,l=>this.change({humidity_entity:l}))}</label>
        <label>Offset-Entität${T(e.number,r.offset_entity,l=>this.change({offset_entity:l}),{empty:"automatisch am Thermostat"})}</label>
        <div class="row">
          <div><div>Schulferien = Wochenende</div><div class="muted small">Mo–Fr in den Ferien gilt der Samstagsplan</div></div>
          ${B(r.school_holidays_weekend,"Schulferien wie Wochenende",()=>this.change({school_holidays_weekend:!r.school_holidays_weekend}))}
        </div>
        <div class="actions">
          ${i?a`<button class="btn danger" @click=${()=>this.deleteRoom(i)}>Raum entfernen</button><span class="grow"></span>`:a`<button class="btn" @click=${this.cancel}>Abbrechen</button>`}
          <button class="btn primary" ?disabled=${!!i&&!this.dirty} @click=${this.save}>${i?"Änderungen speichern":"Raum anlegen"}</button>
        </div>
        ${i?a`<div class="muted small">Beim Speichern lädt die Heizung kurz neu.</div>`:d}
      </div>`}pickClimate(e){let r=this.form,i=this.store.cfg?.candidates.suggest[e]??{};this.change({climate_entity:e,window_entities:!this.room||!r.window_entities.length?[...i.window_entities??[]]:r.window_entities,temperature_entity:r.temperature_entity||i.temperature_entity||"",humidity_entity:r.humidity_entity||i.humidity_entity||"",name:r.name||i.name||""})}toggleWindow(e){let r=this.form.window_entities;this.change({window_entities:r.includes(e)?r.filter(i=>i!==e):[...r,e]})}cancel(){this.store.addingRoom=!1,this.store.notify()}async save(){let e=this.room,r=await this.store.configure({type:"heating_manager/subentry_save",subentry_type:"room",...e?{subentry_id:e.id}:{},data:this.form},e?"Raum gespeichert":"Raum angelegt");r&&(e?(await this.updateComplete,this.reset()):r.subentry_id&&(this.store.addingRoom=!1,this.store.openNewRoom(r.subentry_id)))}async deleteRoom(e){let r=`Raum „${e.title}“ entfernen? Wochenplan und Einstellungen dieses Raums gehen verloren. Das Thermostat behält seinen letzten Wert.`;confirm(r)&&await this.store.configure({type:"heating_manager/subentry_delete",subentry_id:e.id},"Raum entfernt")&&this.store.openView("overview")}};st.styles=[_,Gt],k([C({attribute:!1})],st.prototype,"room",2),k([D()],st.prototype,"form",2),k([D()],st.prototype,"dirty",2);$("heating-manager-room-form",st);var Jt=class extends x{render(){let t=this.store.room,e=this.store.cfg?.rooms.find(n=>n.id===t?.id);if(!t||!e)return a`<div class="empty">Lade Einrichtung …</div>`;let r=n=>this.store.send({type:"heating_manager/set_room",room_id:t.id,...n},"Gespeichert"),i=t.preheat;return a`<div class="setup">
      <div>
        <h3>Temperaturen &amp; Zeiten</h3>
        ${et.map(n=>K(S[n],u(t.temps[n]),"°C",o=>r({temps:{[n]:y(t.temps[n]+.5*o,5,30)}})))}
        ${V("Vorheizen selbst lernen",B(i.auto,"Vorheizen selbst lernen",()=>r({preheat_auto:!i.auto})),this.learned(t))}
        ${i.auto&&i.learned?d:K("Vorheizen",t.lead,"min",n=>r({lead:y(t.lead+5*n,0,180)}),i.auto?"gilt, bis genug gemessen ist":"wärmere Stufe so viel früher")}
        ${t.has_windows?a`${K("Fenster offen bis Pause",be(t.window_open_delay),"",n=>{let o=t.window_open_delay+n<=60?15:30;r({window_open_delay:y(t.window_open_delay+o*n,0,900)})})}${K("Fenster zu bis Weiterheizen",be(t.window_close_delay),"",n=>r({window_close_delay:y(t.window_close_delay+5*n,0,600)}))}`:d}
        ${t.offset_entity?this.offset(t):d}
      </div>
      <div><heating-manager-room-form .store=${this.store} .room=${e}></heating-manager-room-form></div>
    </div>`}learned(t){let e=t.preheat;if(!e.auto)return"misst, wie schnell der Raum warm wird";if(!t.temperature_entity)return"braucht einen Temperaturfühler im Raum";if(!e.learned)return`${Math.min(e.samples,e.needed)} von ${e.needed} Messungen – je Wechsel auf Komfort eine`;let r=()=>{confirm(`Gelernte Aufheizzeit für ${t.name} verwerfen und neu messen?`)&&this.store.send({type:"heating_manager/set_room",room_id:t.id,preheat_reset:!0},"Lernt neu")};return a`gelernt: rund ${e.per_degree} min je Grad (${e.samples} Messungen), höchstens 2 h früher ·
      <button class="inline" @click=${r}>neu lernen</button>`}offset(t){let e=t.offset??0,r=t.remote_measurement?e!==0?a`<b class="alert">Bei Fernmessung verfälscht ein Offset ≠ 0 die Regelung</b>`:"Fernmessung an – bleibt bei 0":"korrigiert die Messung am Thermostat";return K("Offset am Thermostat",h(t.offset)?`${t.offset>0?"+":""}${u(t.offset)}`:"–","K",i=>{let[n,o,c]=t.offset_limits??[-5,5,.5],l=Math.round(y(e+c*i,n,o)*100)/100;this.store.send({type:"heating_manager/set_offset",room_id:t.id,value:l},"Gespeichert")},r)}};Jt.styles=[_,w`
      .setup { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 20px; }
      h3 { margin: 0 0 4px; font-size: 16px; font-weight: 600; }
      .inline { border: none; background: none; padding: 0; color: var(--primary-color); font-weight: 600; }
      .alert { color: var(--error-color, #d93f3f); }
    `];$("heating-manager-room-setup",Jt);var Rt=kt.slice(0,5),Qt=["sat","sun"],F=15,Pr=1440,P=s=>+s.slice(0,2)*60+ +s.slice(3,5),ee=s=>`${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`,$e=()=>kt[(new Date().getDay()+6)%7],we=s=>s.map(t=>({...t})),te=(s,t)=>s.length===t.length&&s.every((e,r)=>e.start===t[r].start&&e.stage===t[r].stage),rr=s=>({wd:Rt.every(t=>te(s[t],s.mon)),we:te(s.sat,s.sun)}),re=(s,t)=>t.wd&&Rt.includes(s)?Rt:t.we&&Qt.includes(s)?Qt:[s],_e=s=>s.length===5?"Mo–Fr":s.length===2?"Sa–So":St[s[0]],Tt=(s,t)=>t+1<s.length?P(s[t+1].start):Pr,ir=(s,t,e)=>{let r=P(s[t-1].start)+F,i=Tt(s,t)-F,n=ee(y(Math.round(e/F)*F,r,i));return s.map((o,c)=>c===t?{...o,start:n}:o)},sr=s=>{let t=0,e=0;s.forEach((n,o)=>{let c=Tt(s,o)-P(n.start);c>e&&(e=c,t=o)});let r=P(s[t].start)+Math.round(e/2/F)*F,i={start:ee(r),stage:s[t].stage==="comfort"?"eco":"comfort"};return[...s.slice(0,t+1),i,...s.slice(t+1)]},nr=s=>[...s].sort((t,e)=>P(t.start)-P(e.start));var ht=s=>s/14.4,ie=class extends x{get day(){return this.store.day??$e()}render(){let t=this.store.room;if(!t)return d;let e=this.store.linksFor(t);return a`<div class="week">
        ${kt.map(r=>this.dayBar(t,r,e))}
        <div class="scale"><span></span><span class="ticks"><i style="left:0">0</i><i style="left:25%">6</i><i style="left:50%">12</i><i style="left:75%">18</i><i style="left:100%">24 Uhr</i></span></div>
      </div>
      <div class="legend">
        ${et.map(r=>a`<span><span class="dot sq" style="background:${N[r]}"></span>${S[r]} ${z(t.temps[r])}</span>`)}
        <span class="muted">Feiertage wie Sonntag${t.school_weekend?" · Ferien wie Samstag":""}</span>
      </div>
      ${this.store.admin?this.editor(t,e):d}`}dayBar(t,e,r){let i=re(this.day,r).includes(e),n=i&&this.store.draft||t.program[e],o=new Date,c=e===$e();return a`<button class="day ${v({sel:e===this.day,grp:i&&e!==this.day,today:c})}" aria-label="${St[e]} bearbeiten"
      @click=${()=>{this.store.day=e,this.setDraft(void 0)}}>
      <span class="dl">${qe[e]}</span><span class="dbar">${n.map((l,p)=>{let g=P(l.start),m=Tt(n,p);return a`<span class="seg" title="${l.start}–${m===1440?"24:00":ee(m)} ${S[l.stage]}"
          style="left:${ht(g)}%;width:${ht(m-g)}%;background:${N[l.stage]}"></span>`})}${c?a`<span class="now" style="left:${ht(o.getHours()*60+o.getMinutes())}%"></span>`:d}</span>
    </button>`}editor(t,e){let{draft:r,copyRooms:i}=this.store,n=r??t.program[this.day],o=this.store.data?.rooms.filter(l=>l.id!==t.id)??[],c=(l,p)=>a`<button class="tg ${v({on:e[l]})}" aria-pressed=${e[l]?"true":"false"} @click=${()=>this.toggleLink(t,l)}>${p}</button>`;return a`<div class="editor">
      <div class="et"><b>${_e(re(this.day,e))} bearbeiten</b><span class="muted small">${r?"nicht gespeichert":"Übergänge ziehen"}</span></div>
      ${this.bigBar(n)} ${n.map((l,p)=>this.blockRow(n,l,p))}
      <button class="add" @click=${()=>this.setDraft(sr(n))}>${R("plus")}Zeitblock</button>
      <div class="links">
        ${c("wd","Mo–Fr gleich")} ${c("we","Sa–So gleich")}
        <span class="grow"></span>
        <button class="btn" ?disabled=${!r} @click=${()=>this.setDraft(void 0)}>Verwerfen</button>
        <button class="btn primary" ?disabled=${!r} @click=${()=>this.save(t)}>Speichern</button>
      </div>
      ${o.length?a`<details class="copyr">
            <summary>Wochenplan auf andere Räume übertragen</summary>
            <div class="wrap">
              ${o.map(l=>q(i.has(l.id),l.name,()=>{i.delete(l.id)||i.add(l.id),this.store.notify()}))}<button class="btn sm" ?disabled=${!i.size} @click=${()=>this.copy(t,o)}>Übertragen</button>
            </div>
          </details>`:d}
    </div>`}bigBar(t){return a`<div class="bigbar">
      ${t.map((e,r)=>{let i=P(e.start),n=Tt(t,r)-i,o={first:r===0,last:r===t.length-1};return a`<span class="bseg ${v(o)}" style="left:${ht(i)}%;width:${ht(n)}%;background:${N[e.stage]}"><span>${n>=150?`${S[e.stage]} ${e.start}`:""}</span></span>`})}
      ${t.map((e,r)=>r===0?d:a`<button class="hdl" style="left:${ht(P(e.start))}%" aria-label="Wechsel ${e.start} verschieben (Pfeiltasten: 15 Minuten)"
        @pointerdown=${i=>this.drag(i,r)} @keydown=${i=>this.nudge(i,t,r)}><span>${e.start}</span></button>`)}
    </div>`}blockRow(t,e,r){let i=n=>this.setDraft(t.map((o,c)=>c===r?{...o,...n}:o));return a`<div class="brow">
      ${r===0?a`<span class="time t0">00:00</span>`:a`<input type="time" class="time" step="900" aria-label="Beginn" .value=${e.start} @change=${n=>{let o=n.target;o.value&&i({start:o.value})}} @blur=${n=>{let o=n.target;o.value||(o.value=e.start)}}>`}
      <span class="sgroup">${et.map(n=>a`<button class="sbtn ${v({on:e.stage===n})}" style="--c:${N[n]}" aria-pressed=${e.stage===n?"true":"false"}
        @click=${()=>i({stage:n})}>${S[n]}</button>`)}</span>
      ${r===0?a`<span class="ib"></span>`:a`<button class="icon" aria-label="Zeitblock löschen" @click=${()=>this.setDraft(t.filter((n,o)=>o!==r))}>${R("close")}</button>`}
    </div>`}setDraft(t){this.store.draft=t,this.store.notify()}move(t,e){let r=this.store.draft??this.store.room?.program[this.day];if(!r?.[t])return;let i=ir(r,t,e);i[t].start!==r[t].start&&this.setDraft(i)}drag(t,e){let r=t.currentTarget,i=r.parentElement.getBoundingClientRect();r.setPointerCapture(t.pointerId),t.preventDefault();let n=new AbortController,{signal:o}=n;r.addEventListener("pointermove",c=>this.move(e,(c.clientX-i.left)/i.width*1440),{signal:o}),r.addEventListener("pointerup",()=>n.abort(),{signal:o}),r.addEventListener("pointercancel",()=>n.abort(),{signal:o})}nudge(t,e,r){t.key!=="ArrowLeft"&&t.key!=="ArrowRight"||(t.preventDefault(),this.move(r,P(e[r].start)+(t.key==="ArrowRight"?F:-F)))}async save(t){let e=this.store.draft;if(!e)return;let r=nr(e),i={...t.program};re(this.day,this.store.linksFor(t)).forEach(o=>i[o]=we(r)),await this.store.send({type:"heating_manager/set_program",room_id:t.id,program:i},"Wochenplan gespeichert")&&this.store.draft===e&&this.setDraft(void 0)}toggleLink(t,e){let r=this.store.linksFor(t);if(r[e])return r[e]=!1,this.store.notify();let i=e==="wd"?Rt:Qt,n=this.store.day&&i.includes(this.store.day)?this.store.day:i[0],o=this.day===n&&this.store.draft||t.program[n],c=i.some(l=>!te(t.program[l],o));c&&!confirm(`Plan von ${St[n]} für ${_e(i)} übernehmen?`)||(r[e]=!0,this.store.day=n,this.setDraft(c?we(o):void 0),c&&this.save(t))}async copy(t,e){let r=e.filter(n=>this.store.copyRooms.has(n.id));!confirm(`Wochenplan von ${t.name} für ${r.map(n=>n.name).join(", ")} übernehmen? Deren bisherige Pläne werden ersetzt.`)||!await this.store.send({type:"heating_manager/copy_program",source_room_id:t.id,target_room_ids:r.map(n=>n.id)},"Wochenplan übertragen")||(r.forEach(n=>this.store.forgetLinks(n.id)),this.store.copyRooms.clear(),this.store.notify())}};ie.styles=[_,w`
      .week { display: flex; flex-direction: column; gap: 4px; }
      .day { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 3px 6px; border: none; border-radius: 8px; background: transparent; text-align: left; }
      .day:hover { background: var(--secondary-background-color); }
      .day.sel { background: color-mix(in srgb, var(--primary-color) 14%, transparent); }
      .day.grp { background: color-mix(in srgb, var(--primary-color) 6%, transparent); }
      .dl { width: 26px; font-size: 13px; font-weight: 600; color: var(--secondary-text-color); }
      .day.today .dl { color: var(--primary-color); }
      .dbar { position: relative; flex: 1; height: 22px; border-radius: 6px; overflow: hidden; background: var(--divider-color, #eceef1); }
      .seg { position: absolute; top: 0; bottom: 0; }
      .now { position: absolute; top: -2px; bottom: -2px; width: 2px; background: var(--primary-text-color); }
      .scale { display: flex; gap: 10px; padding: 0 6px; }
      .scale > span:first-child { width: 26px; }
      .ticks { position: relative; flex: 1; height: 14px; }
      .ticks i { position: absolute; transform: translateX(-50%); font-style: normal; font-size: 11px; color: var(--secondary-text-color); }
      .ticks i:first-child { transform: none; }
      .ticks i:last-child { transform: translateX(-100%); }
      .legend { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 10px; font-size: 13px; }
      .legend span { display: inline-flex; align-items: center; gap: 6px; }
      .dot.sq { width: 10px; height: 10px; border-radius: 3px; }
      .editor { margin-top: 16px; padding: 16px; border-radius: 14px; background: var(--secondary-background-color, #f6f7f9); display: flex; flex-direction: column; gap: 8px; }
      .et { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
      .bigbar { position: relative; height: 44px; border-radius: 10px; margin: 6px 0 18px; background: var(--divider-color, #e6e8ec); touch-action: none; }
      .bseg { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; overflow: hidden; color: #fff; font-size: 12px; font-weight: 600; white-space: nowrap; }
      .bseg span { padding-left: 8px; }
      .bseg.first { border-top-left-radius: 10px; border-bottom-left-radius: 10px; }
      .bseg.last { border-top-right-radius: 10px; border-bottom-right-radius: 10px; }
      .hdl { position: absolute; top: -6px; bottom: -6px; width: 28px; margin-left: -14px; border: none; background: transparent; cursor: ew-resize; touch-action: none; padding: 0; }
      .hdl::before { content: ""; position: absolute; left: 12px; top: 2px; bottom: 2px; width: 4px; border-radius: 2px; background: var(--card-background-color, #fff); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25); }
      .hdl span { position: absolute; top: calc(100% + 1px); left: 50%; transform: translateX(-50%); font-size: 11px; color: var(--secondary-text-color); white-space: nowrap; }
      .brow { display: flex; align-items: center; gap: 8px; }
      .t0 { display: inline-block; text-align: center; color: var(--secondary-text-color); }
      .sgroup { display: flex; gap: 4px; flex: 1; min-width: 0; }
      .sbtn { flex: 1; min-height: 40px; padding: 0 4px; border-radius: 10px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-size: 13.5px; min-width: 0; }
      .sbtn.on { background: var(--c); border-color: var(--c); color: #fff; font-weight: 600; }
      .ib { width: 40px; flex: none; }
      .links { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 4px; }
      .tg { min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-size: 14px; }
      .tg.on { background: var(--primary-text-color); color: var(--card-background-color, #fff); border-color: var(--primary-text-color); }
      .copyr { margin-top: 6px; font-size: 14px; }
      .copyr summary { cursor: pointer; color: var(--primary-color); font-weight: 600; padding: 6px 0; }
    `];$("heating-manager-week-plan",ie);var or=2*Math.PI*84,se=class extends x{render(){let t=this.store,e=t.room;if(!e)return d;let r=rt(e.next_change),i=[["plan","Wochenplan"],["hist","Verlauf"]];t.admin&&i.push(["setup","Einrichtung"]);let n=i.some(([o])=>o===t.tab)?t.tab:"plan";return a`${this.strip(e)}
      <div class="split">
        <section class="card side">
          <div class="rh"><h2>${e.name}</h2>${Kt(e,t.target(e))}</div>
          ${this.ring(e)} ${this.banners(e)}
          <div class="quick">${et.map(o=>this.quick(e,o))}</div>
          <div class="hint">Schnellwahl gilt bis zum nächsten Wechsel${r?` (${r})`:""}</div>
          <div class="row"><span>Plan aktiv</span>${B(e.active,"Plan aktiv",()=>t.send({type:"heating_manager/set_room",room_id:e.id,active:!e.active},e.active?"Plan aus":"Plan an"))}</div>
          ${this.stats(e)} ${this.air(e)}
        </section>
        <section class="card main">
          <div class="tabs" role="tablist">
            ${i.map(([o,c])=>a`<button role="tab" aria-selected=${o===n?"true":"false"} class=${v({on:o===n})} @click=${()=>t.openTab(o)}>${c}</button>`)}
          </div>
          ${n==="plan"?a`<heating-manager-week-plan .store=${t}></heating-manager-week-plan>`:n==="hist"?a`<heating-manager-history .store=${t}></heating-manager-history>`:a`<heating-manager-room-setup .store=${t}></heating-manager-room-setup>`}
        </section>
      </div>`}strip(t){return a`<div class="strip">
      <button class="link" @click=${()=>this.store.openView("overview")}>‹ Übersicht</button>
      ${this.store.data?.rooms.map(e=>a`<button class="rp ${v({on:e===t})}" aria-current=${e===t?"true":"false"} @click=${()=>this.store.openRoom(e.id)}>
          <span class="dot" style="background:${it[pt(e,this.store.target(e))].color}"></span>${e.name}
          ${h(e.current_temperature)?a`<span class="pt">${z(e.current_temperature)}</span>`:d}
        </button>`)}
    </div>`}ring(t){let e=t.current_temperature,r=this.store.target(t),i=h(e)?y((e-15)/10,0,1)*or:0,n=t.stage?N[t.stage]:Ke,o=!!t.manual||h(this.store.targets.get(t.id));return a`<div class="ringrow">
      <button class="big" aria-label="Solltemperatur senken" @click=${()=>this.store.stepTarget(t,-1)}>–</button>
      <div class="ring">
        <svg viewBox="0 0 200 200" role="img" aria-label="${t.name}: ${h(e)?u(e):"–"} Grad, Soll ${h(r)?u(r):"–"}">
          <circle cx="100" cy="100" r="84" fill="none" class="rt" stroke-width="12"></circle>
          <circle cx="100" cy="100" r="84" fill="none" stroke=${n} stroke-width="12" stroke-linecap="round"
            stroke-dasharray="${i.toFixed(1)} ${or.toFixed(1)}" transform="rotate(-90 100 100)"></circle>
        </svg>
        <div class="rv">
          <div class="rn">${h(e)?u(e):"–"}°</div>
          <div class="rs">${o?"Manuell":"Soll"} <b>${z(r)}</b></div>
          ${t.reason==="vacation"?a`<div class="rs2" style="color:${Wt}">Urlaub</div>`:t.stage?a`<div class="rs2" style="color:${n}">${S[t.stage]}</div>`:d}
        </div>
      </div>
      <button class="big" aria-label="Solltemperatur erhöhen" @click=${()=>this.store.stepTarget(t,1)}>+</button>
    </div>`}quick(t,e){let r=t.manual?.mode==="next"&&Math.abs(t.manual.target-t.temps[e])<.05;return a`<button class="qs ${v({on:r})}" style="--c:${N[e]}" aria-pressed=${r?"true":"false"}
      @click=${()=>this.store.send({type:"heating_manager/set_manual",room_id:t.id,stage:e},`${S[e]} bis zum nächsten Wechsel`)}
    >${S[e]}</button>`}banners(t){return[this.manualBanner(t),this.underheatBanner(t),this.airingBanner(t),this.humidityBanner(t)]}manualBanner(t){let e=t.manual;if(!e)return d;let r=e.until?`bis ${rt(e.until)}`:e.mode==="keep"?"bis du zurückstellst":"bis zum nächsten Wechsel";return a`<div class="ban manual">
      <span>Von Hand ${z(e.target)} ${r} · Plan wäre ${z(t.target)}</span>
      <button class="link" @click=${()=>this.store.send({type:"heating_manager/reset_manual",room_id:t.id},"Zurück zum Plan")}>Zurück zum Plan</button>
    </div>`}underheatBanner(t){if(!t.underheat)return d;let e=this.store.target(t);return a`<div class="ban slow">
      <b>Wird seit ${jt(dt(t.underheat_since))} nicht warm</b> – ${h(t.current_temperature)?u(t.current_temperature):"–"} statt ${h(e)?u(e):"–"} °C
      <div class="bs">${t.underheat_hint}</div>
    </div>`}airingBanner(t){if(!t.paused&&!t.window_alert)return d;let e=dt(t.window_open_since),r=t.airing_minutes,i=!!r&&e>=r,n=this.store.data?.outdoor.temperature;return a`<div class="ban air ${v({over:i})}">
      <b>Lüftet seit ${e} min${i?" – bitte schließen":""}</b>
      <div class="bs">${r?h(n)?`bei ${u(n)} °C draußen reichen ${r} min`:`${r} min reichen`:"Heizung pausiert, solange ein Fenster offen ist"}</div>
      <div class="bar"><span style="width:${r?Math.min(100,e/r*100):100}%"></span></div>
    </div>`}humidityBanner(t){if(t.window_open_since||!t.humid&&!t.mold_risk)return d;let e=t.airing_worth?h(t.airing_gain)?"Lüften lohnt sich: Draußen ist es trockener.":"Bitte kurz stoßlüften.":"Lüften hilft gerade nicht: Draußen ist es nicht trockener. Etwas wärmer heizen hilft.";return a`<div class="ban air ${v({slow:t.mold_risk})}">
      <b>${t.mold_risk?"Schimmelgefahr – seit Stunden zu feucht":"Luft zu feucht"}</b>
      <div class="bs">${e}</div>
    </div>`}air(t){if(!h(t.current_humidity))return d;let e=(o,c,l,p=!1)=>a`<div class="al"><span>${o}<small>${l}</small></span><b class=${v({alert:p})}>${c}</b></div>`,r=t.airing_gain,i=t.last_airing,n=i?i.grams>=.1?`${u(i.grams)} g/m³ trockener`:"nicht trockener":"";return a`<div class="air">
      ${h(t.wall_humidity)?e("An kalten Wänden",`ca. ${t.wall_humidity} %`,"geschätzt, kritisch ab 80 %",t.wall_humidity>=80):d}
      ${h(r)?e("Lüften",r>=1?"bringt etwas":"bringt kaum etwas",r>0?`Außenluft ${u(r)} g/m³ trockener`:`Außenluft ${u(-r)} g/m³ feuchter`):d}
      ${i?e("Zuletzt gelüftet",`${i.before} → ${i.after} %`,`${this.when(i.at)}, ${i.minutes} min · ${n}`):d}
    </div>`}when(t){let e=new Date(t),r=e.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"});return e.toDateString()===new Date().toDateString()?`heute ${r}`:`${e.toLocaleDateString("de-DE",{day:"numeric",month:"numeric"})} ${r}`}stats(t){let e=(c,l,p=!1)=>a`<div class="stat"><div class="sl">${c}</div><div class="sv ${v({alert:p})}">${l}</div></div>`,r=e("Taupunkt",z(t.dew_point)),i=t.remote_measurement===null?"–":t.remote_measurement?"an":"aus",n=h(t.valve_hours_today)&&(t.heating_hours_today??0)>0?a`<div class="ss">≈ ${u(t.valve_hours_today)} h voll offen</div>`:d,o=t.preheat.starts&&!t.manual&&t.preheat.minutes?a`<div class="ss">heizt ab ${rt(t.preheat.starts)}</div>`:d;return a`<div class="stats">
      ${e("Feuchte",h(t.current_humidity)?`${u(t.current_humidity,0)} %`:"–",(t.current_humidity??0)>t.humidity_limit)}
      ${h(t.battery)?r:e("Fernmessung",i)}
      ${e("Ventil",h(t.valve)?`${u(t.valve,0)} %`:"–")}
      ${e("Heute geheizt",h(t.heating_hours_today)?a`${u(t.heating_hours_today)} h${n}`:"–")}
      ${t.next_change?e(`Ab ${rt(t.next_change)}`,a`${t.next_stage?S[t.next_stage]:"–"}${o}`):e("Nächster Wechsel","–")}
      ${h(t.battery)?e("Batterie",`${u(t.battery,0)} %`,t.problems.includes("battery")):r}
    </div>`}};se.styles=[_,w`
      .strip { display: flex; align-items: center; gap: 8px; overflow-x: auto; margin-bottom: 16px; scrollbar-width: none; padding: 2px; }
      .strip::-webkit-scrollbar { display: none; }
      .rp { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); }
      .rp.on { background: var(--primary-text-color); color: var(--card-background-color, #fff); border-color: var(--primary-text-color); }
      .pt { opacity: 0.7; }
      .split { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
      .side { flex: 1 1 320px; display: flex; flex-direction: column; gap: 12px; }
      .main { flex: 999 1 520px; min-width: 0; }
      .ringrow { display: flex; align-items: center; justify-content: center; gap: 16px; }
      .big { width: 52px; height: 52px; flex: none; border-radius: 50%; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-size: 24px; line-height: 1; }
      .big:active { background: var(--secondary-background-color); }
      .ring { position: relative; width: 200px; height: 200px; }
      .ring svg { width: 100%; height: 100%; display: block; }
      .rt { stroke: var(--divider-color, #eef0f3); }
      .rv { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
      .rn { font-size: 46px; font-weight: 600; letter-spacing: -0.02em; line-height: 1; font-variant-numeric: tabular-nums; }
      .rs { font-size: 14px; color: var(--secondary-text-color); margin-top: 8px; }
      .rs b { color: var(--primary-text-color); }
      .rs2 { font-size: 12px; font-weight: 600; margin-top: 2px; }
      .ban { padding: 10px 14px; border-radius: 12px; font-size: 14px; --tone: #3d7bea; background: color-mix(in srgb, var(--tone) 13%, var(--card-background-color, #fff)); }
      .ban.manual { --tone: #7c5cd6; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; color: color-mix(in srgb, #5b43b8 65%, var(--primary-text-color)); }
      .ban.manual .link { color: inherit; }
      .ban.slow, .ban.air.slow { --tone: #c2410c; color: color-mix(in srgb, #b23a0a 70%, var(--primary-text-color)); }
      .ban.air { color: color-mix(in srgb, #2d6bda 70%, var(--primary-text-color)); }
      .ban.air.over { --tone: #e8701e; color: color-mix(in srgb, #c25a12 70%, var(--primary-text-color)); }
      .bs { font-size: 12.5px; margin-top: 2px; }
      .bar { height: 6px; border-radius: 3px; margin-top: 8px; overflow: hidden; background: color-mix(in srgb, currentColor 18%, transparent); }
      .bar span { display: block; height: 6px; background: currentColor; }
      .quick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .qs { min-height: 44px; border-radius: 12px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 600; font-size: 14px; }
      .qs.on { background: color-mix(in srgb, var(--c) 15%, var(--card-background-color, #fff)); border-color: var(--c); color: var(--c); }
      .hint { font-size: 12px; color: var(--secondary-text-color); text-align: center; margin-top: -4px; }
      .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
      .stat { background: var(--secondary-background-color, #f4f5f7); border-radius: 12px; padding: 9px 12px; }
      .sl { font-size: 12px; color: var(--secondary-text-color); }
      .sv { font-size: 16px; font-weight: 600; margin-top: 2px; }
      .sv.alert { color: var(--error-color, #d93f3f); }
      .ss { font-size: 12px; font-weight: 400; color: var(--secondary-text-color); margin-top: 1px; }
      .air { display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: 1px solid var(--divider-color, #eef0f3); }
      .al { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; font-size: 14px; }
      .al b { white-space: nowrap; font-weight: 600; }
      .al b.alert { color: var(--error-color, #d93f3f); }
      .al small { display: block; font-size: 12px; color: var(--secondary-text-color); }
      .tabs { display: flex; gap: 24px; border-bottom: 1px solid var(--divider-color, #eef0f3); margin: -4px 0 16px; }
      .tabs button { border: none; background: none; padding: 10px 0; font-size: 15px; font-weight: 600; color: var(--secondary-text-color); border-bottom: 2px solid transparent; margin-bottom: -1px; }
      .tabs button.on { color: var(--primary-text-color); border-color: var(--primary-text-color); }
      @container (max-width: 640px) {
        .big { width: 56px; height: 56px; }
        .ring { width: 180px; height: 180px; }
        .rn { font-size: 42px; }
        .tabs { gap: 18px; overflow-x: auto; }
      }
    `];$("heating-manager-room-view",se);var ar=lt(class extends j{constructor(){super(...arguments),this.key=d}render(s,t){return this.key=s,t}update(s,[t,e]){return t!==this.key&&(qt(s),this.key=t),e}});var lr=[["window","Fenster offen"],["humidity","Luftfeuchte"],["problem","Störungen"],["underheat","Raum wird nicht warm"]],mt=class extends x{willUpdate(){if(this.hasUpdated)return;let t=this.recipient?.data??{};this.form={notify_action:t.notify_action??"",person_entity:t.person_entity??"",only_when_home:t.only_when_home!==!1,alerts:t.alerts??lr.map(([e])=>e)}}change(t){this.form={...this.form,...t}}render(){let t=this.store.cfg?.candidates;if(!t)return d;let e=this.form,r=this.recipient;return a`<div class="form">
      <label>Handy / Benachrichtigung${T(t.notify,e.notify_action,i=>this.change({notify_action:i}),{empty:"– auswählen –"})}</label>
      <label>Person (für „nur wenn zu Hause“)${T(t.person,e.person_entity,i=>this.change({person_entity:i}))}</label>
      <div class="row"><span>Nur wenn diese Person zu Hause ist</span>${B(e.only_when_home,"Nur wenn zu Hause",()=>this.change({only_when_home:!e.only_when_home}))}</div>
      <div class="row"><span>Hinweise</span><span class="wrap">${lr.map(([i,n])=>q(e.alerts.includes(i),n,()=>this.change({alerts:e.alerts.includes(i)?e.alerts.filter(o=>o!==i):[...e.alerts,i]})))}</span></div>
      <div class="actions">
        ${r?a`<button class="btn danger" @click=${()=>this.deleteRecipient(r)}>Entfernen</button><span class="grow"></span>`:d}
        <button class="btn" @click=${this.close}>Abbrechen</button><button class="btn primary" @click=${this.save}>Speichern</button>
      </div>
    </div>`}close(){this.dispatchEvent(new CustomEvent("closed"))}async save(){let e={type:"heating_manager/subentry_save",subentry_type:"recipient",...this.recipient?{subentry_id:this.recipient.id}:{},data:this.form};await this.store.configure(e,"Empfänger gespeichert")&&this.close()}async deleteRecipient(t){confirm("Diesen Empfänger entfernen?")&&await this.store.configure({type:"heating_manager/subentry_delete",subentry_id:t.id},"Empfänger entfernt")&&this.close()}};mt.styles=[_,Gt],k([C({attribute:!1})],mt.prototype,"recipient",2),k([D()],mt.prototype,"form",2);$("heating-manager-recipient-form",mt);var Lr=[{entity_id:"next",name:"bis Planwechsel"},{entity_id:"60",name:"1 Stunde"},{entity_id:"120",name:"2 Stunden"},{entity_id:"240",name:"4 Stunden"},{entity_id:"keep",name:"bis Zurückstellen"}],Mr=[{entity_id:"good",name:"gut gedämmt"},{entity_id:"normal",name:"normal"},{entity_id:"old",name:"Altbau, kalte Wände"}],Br={away_delay:[5,0,240,0],vacation_temp:[.5,5,25,16],window_alert_minutes:[1,1,180,0],window_alert_below:[.5,-20,30,0],humidity_threshold:[1,40,95,0],humidity_minutes:[1,1,120,0],battery_low:[5,5,50,20]},Ct=class extends x{render(){let t=this.store.cfg;return this.store.admin?t?a`<div class="grid">${this.presence(t)}${this.holidays(t)}${this.airing(t)}${this.recipients(t)}${this.rooms()}</div>`:a`<div class="empty">Lade Einstellungen …</div>`:a`<div class="card empty">Einstellungen sind nur für Administratoren.</div>`}set(t){return this.store.setOptions(t)}step(t,e,r,i=""){let[n,o,c,l]=Br[t],p=Number(this.store.cfg?.options[t]??l),g=n<1?u(p):p;return K(e,g,r,m=>this.set({[t]:y(p+n*m,o,c)}),i)}entity(t,e,r,i=""){return V(e,T(r,this.store.cfg?.options[t],n=>this.set({[t]:n}),{label:e}),i)}toggle(t,e,r,i){return V(r,B(e,r,()=>this.set({[t]:!e})),i)}presence({options:t,candidates:e}){let r=t.presence_entities??[],i=e.person.map(o=>{let c=r.includes(o.entity_id),l=this.store.hass?.states[o.entity_id]?.state==="home";return q(c,`${o.name}${c?` · ${l?"da":"weg"}`:""}`,()=>this.set({presence_entities:c?r.filter(p=>p!==o.entity_id):[...r,o.entity_id]}))}),n=T(Lr,t.manual_hold||"next",o=>this.set({manual_hold:o}),{allowEmpty:!1,label:"Handänderung gilt"});return a`<section class="card">
      <h2>Anwesenheit</h2>
      ${V("Wer wohnt hier?",a`<span class="wrap">${i.length?i:a`<span class="muted small">Keine Personen</span>`}</span>`,"Sind alle weg, wird auf Eco abgesenkt")}
      ${this.step("away_delay","Absenken nach","min","damit kurze Wege nichts auslösen")}
      ${this.step("vacation_temp","Urlaubstemperatur","°C","gilt in allen Räumen, solange Urlaub an ist")}
      ${V("Handänderung gilt",n,"am Thermostat, in einer App oder mit – / +")}
    </section>`}holidays({options:t,candidates:e}){return a`<section class="card">
      <h2>Feiertage &amp; Ferien</h2>
      ${this.entity("holiday_entity","Feiertage",e.holiday,"gelten wie Sonntag")}
      ${this.entity("school_holiday_entity","Schulferien",e.calendar,"Mo–Fr Samstagsplan in Räumen mit dieser Option")}
      ${this.toggle("valve_exercise",!!t.valve_exercise,"Sommerpflege Ventile","Mai–Sept. mittwochs 11 Uhr 3 min ganz öffnen")}
    </section>`}airing({options:t,candidates:e}){let r=t.airing_auto!==!1,i=t.humidity_auto!==!1;return a`<section class="card">
      <h2>Lüften &amp; Hinweise</h2>
      ${this.entity("outdoor_temperature_entity","Außentemperatur",e.temperature)}
      ${this.entity("outdoor_humidity_entity","Außenfeuchte",e.humidity,"damit Lüften nur empfohlen wird, wenn es hilft")}
      ${this.toggle("airing_auto",r,"Lüftdauer nach Außentemperatur","≤0 °C 5 min · ≤5 °C 8 · ≤10 °C 10 · ≤15 °C 15 · sonst 20 min")}
      ${r?d:this.step("window_alert_minutes","Fenster offen: erinnern nach","min")}
      ${this.step("window_alert_below","Nur wenn draußen unter","°C")}
      ${this.toggle("humidity_auto",i,"Schimmelschutz","Feuchtegrenze nach Raum- und Außentemperatur statt fest")}
      ${i?V("Außenwände",T(Mr,t.wall_insulation||"normal",n=>this.set({wall_insulation:n}),{allowEmpty:!1,label:"Außenwände"}),t.outdoor_temperature_entity?"je kälter die Wand, desto früher der Hinweis":a`<b class="alert">Braucht einen Fühler für die Außentemperatur</b>`):d}
      ${i&&t.outdoor_temperature_entity?d:this.step("humidity_threshold","Lüften bei Feuchte über","%")}
      ${this.step("humidity_minutes","Hinweis, wenn zu feucht seit","min")}
      <div class="row"><div>Ruhezeit</div><span class="wrap">${this.time("quiet_start","Ruhezeit ab")} bis ${this.time("quiet_end","Ruhezeit bis")}</span></div>
    </section>`}time(t,e){let r=()=>String(this.store.cfg?.options[t]??"").slice(0,5);return a`<input type="time" class="time" aria-label=${e} .value=${r()}
      @change=${async i=>{let n=i.target;n.value&&!await this.set({[t]:`${n.value}:00`})&&(n.value=r())}}
      @blur=${i=>{let n=i.target;n.value||(n.value=r())}}>`}recipients({recipients:t,candidates:e}){return a`<section class="card">
      <h2>Empfänger</h2>
      ${t.length?t.map(r=>this.editing===r.id?this.recipientForm(r):this.recipientRow(r,e.notify)):a`<div class="muted small row">Noch keine Empfänger – Hinweise erscheinen dann nur hier und als Sensoren.</div>`}
      ${this.editing==="new"?this.recipientForm():a`<button class="add" @click=${()=>this.editing="new"}>${R("plus")}Empfänger</button>`}
      ${this.step("battery_low","Störung bei Batterie unter","%","Thermostat und Raumfühler")}
      ${this.entity("notify_script","Zusätzlich Skript",e.script,"bekommt title, message, tag, url")}
    </section>`}recipientRow({id:t,title:e,data:r},i){let n=i.find(c=>c.entity_id===r.notify_action)?.name??r.notify_action,o=r.alerts?.length??0;return a`<div class="row">
      <div><b>${e}</b><div class="muted small">${n}${r.person_entity&&r.only_when_home!==!1?" · nur wenn zu Hause":""}</div></div>
      <span class="group"><span class="muted small count">${o} ${o===1?"Hinweisart":"Hinweisarten"}</span>
        <button class="icon" aria-label="${e} bearbeiten" @click=${()=>this.editing=t}>${R("pencil")}</button></span>
    </div>`}recipientForm(t){return ar(t?.id,a`<heating-manager-recipient-form .store=${this.store} .recipient=${t} @closed=${()=>this.editing=void 0}></heating-manager-recipient-form>`)}rooms(){let t=this.store.data?.rooms??[],e=(r,i)=>{let n=t.map(o=>o.id);[n[r],n[r+i]]=[n[r+i],n[r]],this.store.send({type:"heating_manager/set_order",order:n})};return a`<section class="card">
      <h2>Räume</h2>
      ${t.map((r,i)=>a`<div class="row">
        <span class="group">
          <button class="icon" ?disabled=${i===0} aria-label="${r.name} nach oben" @click=${()=>e(i,-1)}>${R("chevron-up")}</button>
          <button class="icon" ?disabled=${i===t.length-1} aria-label="${r.name} nach unten" @click=${()=>e(i,1)}>${R("chevron-down")}</button>
          ${r.name}</span>
        <button class="link" @click=${()=>this.store.openRoom(r.id,"setup")}>Einrichten ›</button>
      </div>`)}
      ${this.store.addingRoom?a`<heating-manager-room-form .store=${this.store}></heating-manager-room-form>`:a`<button class="add" @click=${()=>this.store.openAddRoom()}>${R("plus")}Raum hinzufügen</button>`}
    </section>`}};Ct.styles=[_,w`
      .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 16px; align-items: start; }
      h2 { margin: 0 0 4px; font-size: 16px; font-weight: 600; }
      .group { display: flex; align-items: center; gap: 4px; }
      .alert { color: var(--error-color, #d93f3f); }
      .count { white-space: nowrap; }
    `],k([D()],Ct.prototype,"editing",2);$("heating-manager-settings",Ct);var ne=class{constructor(t,e,r=700){this.pending=new Map;this.send=t,this.changed=e,this.delay=r}get(t){return this.pending.get(t)?.value}set(t,e){clearTimeout(this.pending.get(t)?.timer);let r={value:e};r.timer=setTimeout(async()=>{try{await this.send(t,e)}finally{this.pending.get(t)===r&&this.pending.delete(t),this.changed()}},this.delay),this.pending.set(t,r),this.changed()}};var Hr=600*1e3,oe=class{constructor(){this.error="";this.toast={text:"",show:!1};this.view="overview";this.tab="plan";this.addingRoom=!1;this.copyRooms=new Set;this.links=new Map;this.history=new Zt(()=>this.notify());this.targets=new ne((t,e)=>this.sendTarget(t,e),()=>this.notify());this.hosts=new Set;this.cfgLoading=!1;this.statsAt=0}attach(t){this.hosts.add(t)}detach(t){this.hosts.delete(t)}notify(){this.hosts.forEach(t=>t.requestUpdate())}get admin(){return!!this.hass?.user?.is_admin}get room(){return this.data?.rooms.find(t=>t.id===this.roomId)}target(t){return ve(t,this.targets.get(t.id))}linksFor(t){let e=this.links.get(t.id);return e||this.links.set(t.id,e=rr(t.program)),e}forgetLinks(t){this.links.delete(t)}receive(t){this.data=t,this.room||this.selectRoom(t.rooms[0]?.id),this.view==="settings"&&this.openAwaitedRoom(),this.notify()}fail(t){this.error=t,this.notify()}showToast(t){this.toast={text:t,show:!0},clearTimeout(this.toastTimer),this.toastTimer=setTimeout(()=>{this.toast={text:t,show:!1},this.notify()},1800),this.notify()}async call(t,e,r){if(this.hass)try{let i=await this.hass.callWS(t);return this.error="",e(i),r&&this.showToast(r),i}catch(i){this.error=I(i,"Fehler");return}finally{this.notify()}}async send(t,e){return!!await this.call(t,r=>this.data=r,e)}configure(t,e){return this.call(t,({options:r,rooms:i,recipients:n})=>{this.cfg&&(this.cfg={...this.cfg,options:r,rooms:i,recipients:n})},e)}async setOptions(t){return!!await this.configure({type:"heating_manager/options_set",options:t},"Gespeichert")}async loadConfig(){if(!(!this.admin||!this.hass||this.cfgLoading)){this.cfgLoading=!0;try{this.cfg=await this.hass.callWS({type:"heating_manager/config_get"})}catch(t){this.error=I(t,"Einstellungen nicht lesbar")}this.cfgLoading=!1,this.notify()}}async loadStats(){if(!(!this.hass||Date.now()-this.statsAt<Hr)){this.statsAt=Date.now();try{this.stats=await this.hass.callWS({type:"heating_manager/stats"})}catch(t){this.error=I(t,"Heizzeiten nicht lesbar")}this.notify()}}stepTarget(t,e){this.targets.set(t.id,Ze(this.target(t),e))}async sendTarget(t,e){if(!await this.send({type:"heating_manager/set_manual",room_id:t,target:e}))return;let r=this.data?.rooms.find(i=>i.id===t)?.target;this.showToast(h(r)&&Math.abs(e-r)<.05?"Zurück zum Plan":`Von Hand ${u(e)}°`)}selectRoom(t){t!==this.roomId&&(this.roomId=t,this.draft=void 0,this.day=void 0,this.copyRooms.clear())}openView(t){this.view=t,this.draft=void 0,this.addingRoom=!1,this.awaitedRoom=void 0,t==="settings"&&this.loadConfig(),this.notify()}openRoom(t,e=this.tab){this.selectRoom(t),this.view="room",this.openTab(e)}openNewRoom(t){this.awaitedRoom=t,this.openAwaitedRoom()}openAwaitedRoom(){let t=this.awaitedRoom;!t||!this.data?.rooms.some(e=>e.id===t)||(this.awaitedRoom=void 0,this.openRoom(t,"setup"))}openTab(t){this.tab=t,t==="setup"&&this.loadConfig(),this.notify()}openAddRoom(){this.openView("settings"),this.addingRoom=!0}};var nt=class extends M{constructor(){super(...arguments);this.narrow=!1;this.store=new oe;this.subscription=new It(this,e=>this.receive(e),e=>this.store.fail(e))}set hass(e){this.store.hass=e,this.subscription.setHass(e)}get hass(){return this.store.hass}connectedCallback(){super.connectedCallback(),this.store.attach(this),this.applyHash()}disconnectedCallback(){super.disconnectedCallback(),this.store.detach(this)}receive(e){let r=!this.store.data;this.store.receive(e),r&&this.applyHash()}applyHash(){let e=/room=([^&]+)/.exec(location.hash);if(!e||!this.store.data)return;let r=decodeURIComponent(e[1]);history.replaceState(history.state,"",location.pathname+location.search);let i=this.store.data.rooms.find(n=>n.id===r||n.slug===r);i&&this.store.openRoom(i.id)}render(){let{store:e}=this,{data:r,error:i,toast:n}=e,o=r?.vacation;return a`<header class="top">
        <span class="menu"><ha-menu-button .hass=${this.hass} .narrow=${this.narrow}></ha-menu-button></span>
        <h1 class="title">Heizung</h1>
        <nav class="segnav" aria-label="Bereiche">
          ${this.navButton("overview","Übersicht")}${e.admin?this.navButton("settings","Einstellungen"):d}
        </nav>
        <div class="info">${r?this.info(r):d}</div>
      </header>
      <main>
        ${r?a`${i?a`<div class="err" role="alert">${R("alert-circle-outline")}${i}</div>`:d}
            ${o?.active?a`<div class="vacbar">Urlaub ist an – alle Räume heizen auf ${u(o.temperature??16)} °C, bis du ihn ausschaltest.</div>`:d}
            ${this.body(r)}`:a`<div class="empty">${i||"Lade …"}</div>`}
      </main>
      <div class="toast ${v({show:n.show})}" role="status" aria-live="polite">${n.text}</div>`}navButton(e,r){let i=this.store.view==="settings"==(e==="settings");return a`<button class=${v({on:i})} aria-current=${i?"page":"false"} @click=${()=>this.store.openView(e)}>${r}</button>`}info(e){let{temperature:r,humidity:i}=e.outdoor,n=e.presence.filter(l=>l.home).map(l=>l.name),o=e.vacation.active,c=()=>new Date(e.holiday_next??"").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"});return a`${h(r)?a`<span>Außen <b>${u(r)} °C</b>${h(i)?` · ${u(i,0)} %`:""}</span>`:d}
      ${e.presence.length?a`<span>${n.length?`${n.join(" & ")} zu Hause`:"Niemand zu Hause"}</span>`:d}
      ${e.holiday_today?a`<span>Heute Feiertag</span>`:e.holiday_next?a`<span>Feiertag ${c()}</span>`:d}
      ${e.school_today?a`<span>Schulferien</span>`:d}
      <button class="vac ${v({on:o})}" aria-pressed=${o?"true":"false"} @click=${()=>this.toggleVacation(e)}>${o?"Urlaub an":"Urlaub"}</button>`}toggleVacation({vacation:e}){let r=!e.active,i=r?`Urlaub an – alle Räume ${u(e.temperature??16)} °C`:"Urlaub aus";this.store.send({type:"heating_manager/set_vacation",active:r},i)}body(e){let{store:r}=this;return r.view==="settings"?a`<heating-manager-settings .store=${r}></heating-manager-settings>`:e.rooms.length?r.view==="room"?a`<heating-manager-room-view .store=${r}></heating-manager-room-view>`:a`<heating-manager-overview .store=${r}></heating-manager-overview>`:a`<div class="card empty">
        <ha-icon class="large" icon="mdi:radiator"></ha-icon>
        <p>Noch kein Raum eingerichtet.</p>
        ${r.admin?a`<button class="btn primary" @click=${()=>r.openAddRoom()}>Ersten Raum hinzufügen</button>`:d}
      </div>`}};nt.styles=[_,w`
      :host {
        min-height: 100vh; background: var(--primary-background-color, #f4f5f7); color: var(--primary-text-color, #1e2228);
        font-family: var(--ha-font-family-body, Inter, Roboto, system-ui, sans-serif); container-type: inline-size;
      }
      .top { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; padding: 12px 24px; background: var(--card-background-color, #fff); border-bottom: 1px solid var(--divider-color, #e6e8ec); position: sticky; top: 0; z-index: 2; }
      .menu:has(:not(:defined)) { display: none; }
      .title { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.01em; }
      .segnav { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--secondary-background-color, #e9ebef); }
      .segnav button { min-height: 38px; padding: 0 16px; border: none; border-radius: 9px; background: transparent; color: var(--secondary-text-color); font-weight: 600; }
      .segnav button.on { background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
      .info { margin-left: auto; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; font-size: 14px; color: var(--secondary-text-color); }
      .info b { color: var(--primary-text-color); }
      .vac { min-height: 38px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 600; }
      .vac.on { background: #2f9e6e; border-color: #2f9e6e; color: #fff; }
      .vacbar { margin-bottom: 16px; padding: 12px 16px; border-radius: 12px; background: color-mix(in srgb, #2f9e6e 14%, var(--card-background-color, #fff)); color: color-mix(in srgb, #1f7a55 70%, var(--primary-text-color)); font-weight: 500; }
      .err { display: flex; gap: 8px; align-items: center; padding: 12px 16px; border-radius: 12px; margin-bottom: 16px; background: color-mix(in srgb, #d93f3f 14%, var(--card-background-color, #fff)); color: var(--error-color, #d93f3f); }
      .large { --mdc-icon-size: 40px; color: var(--secondary-text-color); }
      main { max-width: 1200px; margin: 0 auto; padding: 20px 24px 64px; box-sizing: border-box; }
      .toast {
        position: fixed; left: 50%; bottom: 24px; transform: translate(-50%, 20px); opacity: 0; pointer-events: none; background: #1e2228; color: #fff;
        padding: 12px 18px; border-radius: 12px; font-size: 14px; transition: opacity 0.2s, transform 0.2s; z-index: 5;
      }
      .toast.show { opacity: 1; transform: translate(-50%, 0); }
      @media (prefers-reduced-motion: reduce) { .toast { transition: none; } }
      @container (max-width: 640px) {
        .top { padding: 10px 12px; }
        main { padding: 14px 12px 48px; }
        .title { font-size: 20px; }
        .segnav { order: 3; width: 100%; }
        .segnav button { flex: 1; }
        .info { order: 4; margin-left: 0; width: 100%; font-size: 13px; gap: 6px 12px; }
      }
    `],k([C({type:Boolean})],nt.prototype,"narrow",2),k([C({attribute:!1})],nt.prototype,"hass",1);$("heating-manager-panel",nt);Ee("HEIZUNG-PANEL");
/*! Bundled license information:

@lit/reactive-element/css-tag.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

@lit/reactive-element/reactive-element.js:
lit-html/lit-html.js:
lit-element/lit-element.js:
@lit/reactive-element/decorators/custom-element.js:
@lit/reactive-element/decorators/property.js:
@lit/reactive-element/decorators/state.js:
@lit/reactive-element/decorators/event-options.js:
@lit/reactive-element/decorators/base.js:
@lit/reactive-element/decorators/query.js:
@lit/reactive-element/decorators/query-all.js:
@lit/reactive-element/decorators/query-async.js:
@lit/reactive-element/decorators/query-assigned-nodes.js:
lit-html/directive.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

lit-html/is-server.js:
  (**
   * @license
   * Copyright 2022 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

@lit/reactive-element/decorators/query-assigned-elements.js:
lit-html/directives/keyed.js:
  (**
   * @license
   * Copyright 2021 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

lit-html/directives/class-map.js:
  (**
   * @license
   * Copyright 2018 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

lit-html/directive-helpers.js:
lit-html/directives/live.js:
  (**
   * @license
   * Copyright 2020 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)
*/
