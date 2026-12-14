import React,{useEffect,useState} from 'react';
import {Text, TextInput, View, NativeModules, PermissionsAndroid, Platform, Linking} from 'react-native';
import {Alert} from './ui/Dialog';
import {Panel,Btn,ui} from './Panel';
import {FEATURE} from './theme';
import type {Destination} from './search/DestinationSearch';
import type {RouteData} from '../services/directionsService';
import {routePoints} from './map/routePoints';
export type Alarm={name:string;latitude:number;longitude:number;km:number;id:string};
const native=NativeModules.Arrival;
export function useAlarm(){
 const [active,setActive]=useState<Alarm|null>(null);
 useEffect(()=>{if(!native)return;const tick=async()=>{try{const v=JSON.parse(await native.status());setActive(v.running&&v.active?JSON.parse(v.active):null)}catch{setActive(null)}};tick();const id=setInterval(tick,4000);return()=>clearInterval(id)},[]);
 return active;
}
export function Alarms({destination,route,close,preview}:{destination:Destination|null;route:RouteData|null;close:()=>void;preview:(a:Alarm)=>void}){
 const [saved,list]=useState<Alarm[]>([]),[radius,setRadius]=useState('5'),[state,setState]=useState<any>({}),[ready,setReady]=useState(false);
 const reload=async()=>{if(!native)return;const s=JSON.parse(await native.status());list(JSON.parse(s.saved));setState(s);setReady(true)};
 useEffect(()=>{const poll=()=>reload().catch(()=>setReady(false));poll();const t=setInterval(poll,2500);return()=>clearInterval(t)},[]);
 const km=Number(radius.replace(',','.'));
 const active=state.active?JSON.parse(state.active):state.ringing?JSON.parse(state.ringing):null;
 const fail=(e:any)=>Alert.alert('Alarmă GPS',e?.message||'Verifică permisiunile din setări.',[{text:'Închide'},{text:'Setări',onPress:()=>Linking.openSettings()}]);
 const persist=async(next:Alarm[])=>{await native.save(JSON.stringify(next));list(next)};
 const arm=async(a:Alarm)=>{try{
 const p=PermissionsAndroid.PERMISSIONS;
 const requested=[p.ACCESS_FINE_LOCATION,p.ACCESS_COARSE_LOCATION,...(Number(Platform.Version)>=33?[p.POST_NOTIFICATIONS]:[])];
 const granted=await PermissionsAndroid.requestMultiple(requested);
 if(granted[p.ACCESS_FINE_LOCATION]!=='granted'||(Number(Platform.Version)>=33&&granted[p.POST_NOTIFICATIONS]!=='granted'))throw Error('Permite locația precisă și notificările pentru alarmă.');
 const points=routePoints(route,a);await native.arm(JSON.stringify(points?{...a,route:points}:a));setTimeout(()=>reload().catch(fail),600);
 }catch(e){fail(e)}};
 const start=(a:Alarm)=>state.running?Alert.alert('Înlocuiești alarma activă?',a.name,[{text:'Renunță'},{text:'Activează',onPress:()=>arm(a)}]):arm(a);
 return <Panel title="Alarme GPS" close={close} color={FEATURE.alarms}>
 <Text style={ui.text}>O alarmă activă pe telefon. Dacă ai calculat traseul spre destinație, distanța se măsoară pe drum; altfel (sau dacă ieși de pe traseu) în linie dreaptă. Dacă ești deja în rază, alarma pornește la prima poziție precisă.</Text>
 {!ready&&<Text style={ui.text}>Monitorizarea necesită modulul Android.</Text>}
 {state.running||active?<View style={ui.card}><Text style={ui.head}>{state.running?'Monitorizare':'Întreruptă · reactivează'} · {active?.name}</Text><Text style={ui.text}>{state.state}</Text>
 <Btn label="Oprește alarma" press={()=>native.cancel().then(reload).catch(fail)}/></View>:null}
 {destination?<><Text style={ui.head}>{destination.name}</Text><View style={ui.wrap}>{[2,5,10,20].map(n=><Btn key={n} label={n+' km'} primary={km===n} press={()=>setRadius(String(n))}/>)}</View>
 <Text style={ui.text}>Rază personalizată în km · 0,1 – 500</Text>
 <TextInput value={radius} onChangeText={setRadius} keyboardType="decimal-pad" style={ui.input} accessibilityLabel="Rază în kilometri"/>
 <Btn label="Salvează și activează" primary disabled={!ready||!(km>=0.1&&km<=500)} press={async()=>{const {name,latitude,longitude}=destination;const a={id:String(Date.now()),name,latitude,longitude,km};try{await persist([a,...saved]);start(a)}catch(e){fail(e)}}}/></>:<Text style={ui.text}>Selectează o destinație pe hartă ca să creezi o alarmă.</Text>}
 <Text style={ui.head}>Salvate pe telefon</Text>
 {saved.map(a=><View key={a.id} style={ui.card}><Text style={ui.text}>{a.name} · {a.km} km</Text><View style={ui.wrap}><Btn label="Pe hartă" press={()=>preview(a)}/><Btn label="Activează" press={()=>start(a)}/><Btn label="Șterge" press={()=>Alert.alert('Ștergi alarma?',a.name,[{text:'Nu'},{text:'Șterge',onPress:async()=>{try{if(active?.id===a.id)await native.cancel();await persist(saved.filter(s=>s.id!==a.id));await reload()}catch(e){fail(e)}}}])}/></View></View>)}
 <Text style={ui.text}>Verifică volumul alarmelor. GPS-ul slab, restricțiile bateriei și oprirea forțată pot întrerupe alerta. După repornire, reactivează monitorizarea. Alarmele sunt locale, inclusiv după deconectare.</Text>
 </Panel>
}