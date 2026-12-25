// 由擁有者填入 Firebase 公開網頁識別資訊。存取權限由 firestore.rules 保護。
export const RACE_ONLINE = { apiKey: 'AIzaSyCtL5s4RNd4LYlOwaatyH_TfliQWlVAtMs', projectId: 'sea-plunder' };

export const RACE_LIMITS = {
  timeout: 8000, top: 50, nick: 12, max: 1800000,
  min: { 'shallows-1': 30000, 'strait-1': 45000, 'storm-1': 60000,
    'moonlit-1': 40000, 'icefloe-1': 50000, 'atoll-1': 55000 },
  week: 45000, track: 12000,
};
