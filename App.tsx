import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  TextInput,
  Dimensions,
} from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { Reading, sendReading, getLastHourReadings } from './firebaseService';

import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';



interface ChartPoint { time: string; temp: number; }
interface Stats { totalReadings: number; avgTemp: number; minTemp: number; maxTemp: number; }
interface OfflineItem { temp: number; timestamp: number; }

export default function TemperatureMonitor() {
  const [temperature, setTemperature] = useState<number>(22.5);
  const [isMonitoring, setIsMonitoring] = useState<boolean>(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected'|'sending'|'error'|'disconnected'>('disconnected');
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [stats, setStats] = useState<Stats>({ totalReadings:0, avgTemp:0, minTemp:0, maxTemp:0 });
  const [updateInterval, setUpdateInterval] = useState<number>(60);
  const [offlineQueue, setOfflineQueue] = useState<OfflineItem[]>([]);
  const [alertThreshold, setAlertThreshold] = useState<number>(30);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const generateTemperature = (): number => {
    const base = 22;
    const variation = Math.sin(Date.now()/10000)*3;
    const noise = (Math.random()-0.5);
    return parseFloat((base+variation+noise).toFixed(1));
  };

  const sendData = async (temp: number) => {
    setConnectionStatus('sending');
    const reading: Reading = { temperature: temp, timestamp: Date.now(), deviceId: 'device_001' };
    try {
      await sendReading(reading);
      setConnectionStatus('connected');
      if (temp >= alertThreshold) Alert.alert('⚠️ Попередження', `Температура перевищила ${temp}°C`);
      updateStats();
    } catch {
      setConnectionStatus('error');
      setOfflineQueue(prev=>[...prev,{ temp, timestamp: Date.now() }]);
    }
  };

  const updateStats = async () => {
    console.log('updateStats called');
    const readings = await getLastHourReadings();
    console.log('Fetched readings:', readings);
    if (!readings.length) return;
    const temps = readings.map(r=>r.temperature);
    const avg = temps.reduce((a,b)=>a+b,0)/temps.length;
    setStats({ totalReadings: readings.length, avgTemp: parseFloat(avg.toFixed(1)), minTemp: Math.min(...temps), maxTemp: Math.max(...temps) });
    const points: ChartPoint[] = readings.slice(-12).map(r=>({ time: new Date(r.timestamp).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'}), temp: r.temperature }));
    setChartData(points);
  };

  const toggleMonitoring = () => {
    if(isMonitoring){ if(intervalRef.current) clearInterval(intervalRef.current); intervalRef.current=null; setIsMonitoring(false); setConnectionStatus('disconnected'); }
    else{
      setIsMonitoring(true);
      setConnectionStatus('connected');
      const temp = generateTemperature(); setTemperature(temp); sendData(temp);
      intervalRef.current = setInterval(()=>{ const t = generateTemperature(); setTemperature(t); sendData(t); }, updateInterval*1000);
    }
  };

const exportToFile = async () => {
  try {
    const readings = await getLastHourReadings();
    if (!readings.length) {
      Alert.alert("Помилка", "Немає даних для експорту");
      return;
    }

    let txt = "Температурні дані за останню годину:\n\n";
    readings.forEach(r => {
      txt += `${new Date(r.timestamp).toLocaleTimeString('uk-UA')} — ${r.temperature}°C\n`;
    });

    // Створюємо URI для файлу
    const fileUri = "readings.txt";

    // Записуємо файл
    await FileSystem.writeAsStringAsync(fileUri, txt);

    // Відкриваємо шарінг
    await Sharing.shareAsync(fileUri);
  } catch (err) {
    Alert.alert("Помилка експорту", String(err));
    console.error(err);
  }
};



  const syncOfflineData = async () => { for(const item of offlineQueue) await sendData(item.temp); setOfflineQueue([]); };

  useEffect(()=>{ return ()=>{ if(intervalRef.current) clearInterval(intervalRef.current); }; }, []);
  useEffect(()=>{ if(isMonitoring && intervalRef.current){ clearInterval(intervalRef.current); intervalRef.current = setInterval(()=>{ const t=generateTemperature(); setTemperature(t); sendData(t); }, updateInterval*1000); } }, [updateInterval]);

  const formattedChartData = { labels: chartData.map(d=>d.time), datasets:[{ data: chartData.map(d=>d.temp), color:(opacity=1)=>`rgba(255,107,107,${opacity})`, strokeWidth:2 }] };

  const getStatusColor = () => connectionStatus==='connected'? '#4CAF50' : connectionStatus==='sending'? '#2196F3': connectionStatus==='error'? '#F44336':'#9E9E9E';

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>🌡️ Моніторинг Температури</Text>
          <View style={[styles.statusBadge,{backgroundColor:getStatusColor()}]}>
            <Text style={styles.statusText}>{connectionStatus}</Text>
          </View>
        </View>
      </View>
      <View style={styles.temperatureCard}><Text style={styles.temperatureLabel}>Поточна температура</Text><Text style={styles.temperatureValue}>{temperature}°C</Text></View>
      <View style={styles.controlCard}>
        <TouchableOpacity style={[styles.button,isMonitoring?styles.buttonStop:styles.buttonStart]} onPress={toggleMonitoring}><Text style={styles.buttonText}>{isMonitoring?'⏸ Зупинити':'▶ Почати'}</Text></TouchableOpacity>
        <View style={styles.settingRow}><Text>Інтервал (сек):</Text><TextInput style={styles.input} value={String(updateInterval)} onChangeText={txt=>{
            if (txt === '') {
              setUpdateInterval(0);
            } else {
              const parsed = parseInt(txt);
              if (!isNaN(parsed)) setUpdateInterval(parsed);
            }}} keyboardType="numeric"/></View>
        <View style={styles.settingRow}><Text>Поріг (°C):</Text><TextInput style={styles.input} value={String(alertThreshold)} onChangeText={txt=>setAlertThreshold(parseInt(txt)||30)} keyboardType="numeric"/></View>
      </View>
      <View style={styles.statsCard}><Text style={styles.cardTitle}>📊 Статистика</Text>
        <Text>Всього: {stats.totalReadings}</Text>
        <Text>Середня: {stats.avgTemp}°C</Text>
        <Text>Мін: {stats.minTemp}°C</Text>
        <Text>Макс: {stats.maxTemp}°C</Text>
      </View>
      {chartData.length>0 && <View style={styles.chartCard}><LineChart data={formattedChartData} width={Dimensions.get('window').width-40} height={220} yAxisSuffix="°C" chartConfig={{ backgroundColor:'#fff', backgroundGradientFrom:'#fff', backgroundGradientTo:'#fff', decimalPlaces:1, color:(opacity=1)=>`rgba(255,107,107,${opacity})`, labelColor:()=> '#666', propsForDots:{r:'4'} }} bezier style={{borderRadius:16}}/></View>}
      {offlineQueue.length>0 && <View style={styles.offlineCard}><Text>Офлайн даних: {offlineQueue.length}</Text><TouchableOpacity onPress={syncOfflineData}><Text style={styles.syncButton}>Синхронізувати</Text></TouchableOpacity></View>}
      {chartData.length>0 &&<TouchableOpacity style={styles.exportButton} onPress={exportToFile}>
        <Text style={styles.exportText}>⬇️ Експортувати у TXT</Text>
      </TouchableOpacity>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:{flex:1,backgroundColor:'#F5F5F5'},
  header:{backgroundColor:'#2196F3',padding:20,paddingTop:40,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  title:{fontSize:24,fontWeight:'bold',color:'#FFF'},
  statusBadge:{padding:8,borderRadius:10},
  statusText:{color:'#FFF',fontWeight:'bold'},
  temperatureCard:{backgroundColor:'#FFF',margin:15,padding:30,borderRadius:15,alignItems:'center'},
  temperatureLabel:{fontSize:16,color:'#666'},
  temperatureValue:{fontSize:64,fontWeight:'bold',color:'#FF6B6B'},
  controlCard:{backgroundColor:'#FFF',margin:15,padding:20,borderRadius:15},
  button:{padding:15,borderRadius:10,marginBottom:15,alignItems:'center'},
  buttonStart:{backgroundColor:'#4CAF50'},
  buttonStop:{backgroundColor:'#F44336'},
  buttonText:{color:'#FFF',fontWeight:'bold'},
  settingRow:{flexDirection:'row',justifyContent:'space-between',marginTop:10},
  input:{borderWidth:1,borderColor:'#DDD',padding:8,width:80,textAlign:'center'},
  statsCard:{backgroundColor:'#FFF',margin:15,padding:20,borderRadius:15},
  cardTitle:{fontSize:18,fontWeight:'bold',marginBottom:10},
  chartCard:{backgroundColor:'#FFF',margin:15,padding:20,borderRadius:15,alignItems:'center'},
  offlineCard:{padding:15,backgroundColor:'#FFF3CD',margin:15,borderRadius:10},
  syncButton:{color:'#007AFF',fontWeight:'bold'},
  exportButton:{backgroundColor:'#2196F3',padding:15,margin:15,borderRadius:10,alignItems:'center'},
  exportText:{color:'#FFF',fontWeight:'bold'},
});