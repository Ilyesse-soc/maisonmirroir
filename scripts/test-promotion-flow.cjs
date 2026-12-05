const {build}=require('esbuild');
const {chromium}=require('@playwright/test');
const assert=require('node:assert/strict');
const fixture=`import React,{createContext,useContext} from 'react'; export const CartFixture=createContext(null); export function useCart(){return useContext(CartFixture);}`;
(async()=>{
 const bundle=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
 import React,{useState} from 'react';import{createRoot}from'react-dom/client';
 import{CartFixture}from'@/components/CartProvider';
 import{useCartPromotion}from'./components/useCartPromotion';
 import Pay from './components/CartCheckoutButton';
 function Content(){const promo=useCartPromotion();return <><input aria-label="Code" value={promo.promotionInput} onChange={e=>promo.setPromotionInput(e.target.value)}/><button onClick={promo.applyPromotion}>Appliquer</button><button onClick={()=>promo.setPromotionInput('')}>Retirer</button><output>{promo.currentPromotionDiscount}</output><Pay items={[{productId:'modest-era',name:'Modest',quantity:1,unitPrice:29.9,category:'sacs'}]} customer={{firstName:'Fixture',lastName:'Test',email:'fixture@example.test',phone:'',street:'1 rue test',city:'Paris',zip:'75001'}} shippingMethod={{id:'standard'}} shippingPrice={4.25} checkoutEnabled={true} acceptTerms={true} cgvVersion="fixture" promotionCode={promo.currentPromotionCode||undefined} promotionPending={promo.promotionCheckoutBlocked}/></>}
 function App(){const[code,setCode]=useState('');return <CartFixture.Provider value={{items:[{productId:'modest-era',quantity:1,unitPrice:29.9}],promotionCode:code,setPromotionCode:setCode,paypalClientId:'fixture',isProductAvailable:()=>true}}><Content/></CartFixture.Provider>};createRoot(document.getElementById('root')).render(<App/>);`},bundle:true,write:false,jsx:'automatic',plugins:[{name:'fixtures',setup(b){b.onResolve({filter:/^@\/components\/CartProvider$/},()=>({path:'cart',namespace:'mock'}));b.onResolve({filter:/^next\/navigation$/},()=>({path:'router',namespace:'mock'}));b.onResolve({filter:/^@paypal\/react-paypal-js$/},()=>({path:'paypal',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},({path})=>({loader:'jsx',resolveDir:process.cwd(),contents:path==='cart'?fixture:path==='router'?`export const useRouter=()=>({push(){}});`:`import React from'react';export function PayPalScriptProvider({children}){return children;}export function PayPalButtons(props){return <button onClick={async()=>{await props.createOrder();}}>SDK payer</button>;}`}));}}]});
 const browser=await chromium.launch({executablePath:process.env.QA_BROWSER_PATH||chromium.executablePath()});
 try{
  const page=await browser.newPage();let pending=[],requests=[];
  const waitPending=async()=>{for(let n=0;n<100;n++){if(pending.length)return;await page.waitForTimeout(20);}throw new Error('Promotion request timed out');};
  await page.route('https://promo.example.test/**',async route=>{
   const url=route.request().url();if(url.includes('/promotions/validate')){pending.push(route);return;}
   if(url.includes('/paypal/create-order')){requests.push(route.request().postDataJSON());return route.fulfill({json:{id:'FIXTUREORDER',checkoutProof:'fixture'}});}
   return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
  });
  await page.goto('https://promo.example.test');await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.getByLabel('Code').fill('GENERAL15');await page.getByRole('button',{name:'Appliquer',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('output').textContent==='0');
  await page.getByText('Vérifiez ou retirez le code promotionnel avant de payer.').waitFor();
  assert.equal(await page.getByRole('button',{name:'SDK payer'}).count(),0);
  await waitPending();
  await pending.shift().fulfill({json:{code:'GENERAL15',discountCents:448}});
  // Persisting the code revalidates it. Complete that validation as well.
  await waitPending();
  await pending.shift().fulfill({json:{code:'GENERAL15',discountCents:448}});
  await page.getByRole('button',{name:'SDK payer'}).waitFor();assert.equal(await page.locator('output').textContent(),'448');
  await page.getByRole('button',{name:'SDK payer'}).click();await page.waitForTimeout(50);assert.equal(requests[0].order.promotionCode,'GENERAL15');
  await page.getByLabel('Code').fill('SLOWCODE');await page.getByRole('button',{name:'Appliquer',exact:true}).click();
  await waitPending();
  await page.getByRole('button',{name:'Retirer',exact:true}).click();
  await pending.shift().fulfill({json:{code:'SLOWCODE',discountCents:100}});await page.waitForTimeout(100);
  assert.equal(await page.getByLabel('Code').inputValue(),'');assert.equal(await page.locator('output').textContent(),'0');
  console.log('PASS: real React promotion hook and checkout component block payment during verification, forward the validated code, and ignore stale responses after removal. No real payment or email.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
