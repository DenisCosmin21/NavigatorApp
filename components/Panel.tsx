import React from 'react';
import {Modal,ScrollView,Text,TouchableOpacity,StyleSheet,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
export function Panel({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
 return <Modal animationType="slide" onRequestClose={close}><SafeAreaView style={{flex:1,backgroundColor:'#081329'}}>
 <View style={ui.row}><TouchableOpacity onPress={close} accessibilityLabel="Înapoi"><Text style={ui.back}>‹  Hartă</Text></TouchableOpacity><Text style={ui.title}>{title}</Text></View>
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,paddingBottom:60}}>{children}</ScrollView></SafeAreaView></Modal>
}
export function Btn({label,press,primary=false,disabled=false}:{label:string;press:()=>void;primary?:boolean;disabled?:boolean}){
return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={press} style={[ui.button,primary&&{backgroundColor:'#146BE6'},disabled&&{opacity:.52}]}><Text style={ui.btn}>{label}</Text></TouchableOpacity>}
export const ui=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',paddingHorizontal:18,paddingVertical:14,borderBottomWidth:1,borderColor:'#243754'},
 back:{color:'#78CBFF',fontSize:17,fontWeight:'700',paddingVertical:8,paddingRight:22},title:{fontSize:21,color:'white',fontWeight:'800',flex:1},
 text:{fontSize:15,color:'#BECEE6',lineHeight:22,marginVertical:6},head:{color:'white',fontWeight:'700',fontSize:18,marginTop:16,marginBottom:6},
 wrap:{flexDirection:'row',flexWrap:'wrap',gap:7},card:{padding:14,backgroundColor:'#102342',borderRadius:18,marginVertical:7},
 input:{backgroundColor:'#152E51',color:'white',padding:14,fontSize:16,borderRadius:12,marginVertical:8},
 button:{backgroundColor:'#23416A',paddingVertical:13,paddingHorizontal:14,borderRadius:14,marginVertical:4,alignItems:'center',justifyContent:'center',minHeight:46},
 btn:{color:'white',fontWeight:'700',fontSize:15,textAlign:'center'}
});