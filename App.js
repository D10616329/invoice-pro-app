import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, Receipt, RefreshCw, Search, Download, Plus, 
  CheckCircle2, Clock, AlertCircle, Menu, X, PieChart, 
  ChevronRight, Filter, MoreVertical, Trash2, Edit3, Calendar, 
  Settings as SettingsIcon, ShieldCheck, Building2, Lock, 
  Unlock, KeyRound, PlusCircle, Archive, RotateCcw, Inbox
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, collection, onSnapshot, doc, setDoc, 
  addDoc, updateDoc, deleteDoc, query, getDoc 
} from 'firebase/firestore';
import { 
  getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged 
} from 'firebase/auth';

/**
 * --- 部署建議 ---
 * 1. 在 Vercel 的 Environment Variables 設定中加入：
 * REACT_APP_FIREBASE_CONFIG = {"apiKey":"...","authDomain":"...", ...}
 * 2. 或是直接將下方的 JSON.parse 內容替換為你的真實配置 (若不打算開源)
 */

// 修正：加入 typeof process 檢查以防止 ReferenceError
const getFirebaseConfig = () => {
  try {
    if (typeof process !== 'undefined' && process.env && process.env.REACT_APP_FIREBASE_CONFIG) {
      return JSON.parse(process.env.REACT_APP_FIREBASE_CONFIG);
    }
  } catch (e) {
    console.error("無法解析環境變數中的 Firebase 配置", e);
  }
  return JSON.parse(__firebase_config); // 預設使用環境提供的配置
};

const firebaseConfig = getFirebaseConfig();
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'invoice-pro-test-v1';

export default function App() {
  const [user, setUser] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [settings, setSettings] = useState({
    companyTaxId: '',
    govAppId: '',
    govApiKey: '',
    carrierId: '',
    appPassword: '' 
  });
  
  const [savedPassword, setSavedPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newInvoice, setNewInvoice] = useState({
    sellerName: '',
    invNum: '',
    amount: '',
    category: '庶務費',
    note: '',
    date: new Date().toISOString().split('T')[0]
  });

  // 初始化身份驗證
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("身份驗證錯誤:", error);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // 資料同步
  useEffect(() => {
    if (!user) return;

    const invoicesRef = collection(db, 'artifacts', appId, 'public', 'data', 'invoices');
    const unsubInvoices = onSnapshot(invoicesRef, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      docs.sort((a, b) => new Date(b.date) - new Date(a.date));
      setInvoices(docs);
      setLoading(false);
    }, (err) => console.error("Firestore 錯誤:", err));

    const settingsRef = doc(db, 'artifacts', appId, 'users', user.uid, 'config', 'company');
    const unsubSettings = onSnapshot(settingsRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setSettings(data);
        setSavedPassword(data.appPassword || '');
      }
    });

    return () => {
      unsubInvoices();
      unsubSettings();
    };
  }, [user]);

  // --- 操作邏輯 ---

  const handleManualAdd = async (e) => {
    e.preventDefault();
    if (!user) return;
    const amountNum = parseFloat(newInvoice.amount);
    const tax = Math.round(amountNum * 0.05);

    try {
      const invoicesRef = collection(db, 'artifacts', appId, 'public', 'data', 'invoices');
      await addDoc(invoicesRef, {
        ...newInvoice,
        amount: amountNum,
        tax: tax,
        sellerTaxId: settings.companyTaxId || "88888888",
        status: "pending",
        syncedAt: new Date().toISOString(),
        createdBy: user.uid
      });
      setShowAddModal(false);
      setNewInvoice({ sellerName: '', invNum: '', amount: '', category: '庶務費', note: '', date: new Date().toISOString().split('T')[0] });
    } catch (err) {
      console.error("儲存錯誤:", err);
    }
  };

  const handleVerifyPassword = (e) => {
    e.preventDefault();
    if (passwordInput === savedPassword) {
      setIsAuthenticated(true);
      setAuthError(false);
      setPasswordInput('');
    } else {
      setAuthError(true);
      setPasswordInput('');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!user) return;
    setSaveLoading(true);
    try {
      const settingsRef = doc(db, 'artifacts', appId, 'users', user.uid, 'config', 'company');
      await setDoc(settingsRef, settings);
      setSavedPassword(settings.appPassword);
      setTimeout(() => setSaveLoading(false), 800);
    } catch (e) {
      setSaveLoading(false);
    }
  };

  const handleSyncGovData = async () => {
    if (!user || !settings.govAppId) {
      setActiveTab('settings');
      return;
    }
    setSyncing(true);
    // 模擬載具資料匯入
    const mockData = {
      invNum: `JS-${Math.floor(Math.random() * 90000000 + 10000000)}`,
      date: new Date().toISOString().split('T')[0],
      sellerName: "模擬載具發票",
      sellerTaxId: "23060248",
      amount: 500,
      tax: 24,
      category: "交通費",
      status: "pending",
      note: "由載具自動同步"
    };
    try {
      const invoicesRef = collection(db, 'artifacts', appId, 'public', 'data', 'invoices');
      await addDoc(invoicesRef, { ...mockData, syncedAt: new Date().toISOString() });
      setTimeout(() => setSyncing(false), 1200);
    } catch (e) {
      setSyncing(false);
    }
  };

  const updateStatus = async (id, newStatus) => {
    const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'invoices', id);
    await updateDoc(docRef, { status: newStatus });
  };

  const deleteInvoice = async (id) => {
    const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'invoices', id);
    await deleteDoc(docRef);
  };

  const stats = useMemo(() => {
    const total = invoices.reduce((sum, inv) => sum + inv.amount, 0);
    const pending = invoices.filter(i => i.status === 'pending').length;
    const taxes = invoices.reduce((sum, inv) => sum + (inv.tax || 0), 0);
    return { total, pending, taxes };
  }, [invoices]);

  const pendingInvoices = invoices.filter(inv => 
    inv.status === 'pending' && (inv.sellerName.includes(searchTerm) || inv.invNum.includes(searchTerm))
  );

  const archivedInvoices = invoices.filter(inv => 
    inv.status === 'approved' && (inv.sellerName.includes(searchTerm) || inv.invNum.includes(searchTerm))
  );

  const needsAuth = (activeTab === 'list' || activeTab === 'settings' || activeTab === 'archived') && savedPassword && !isAuthenticated;

  const SidebarItem = ({ icon: Icon, label, id, badge = 0 }) => (
    <button
      onClick={() => { setActiveTab(id); setIsMobileMenuOpen(false); }}
      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all ${
        activeTab === id ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-400 hover:bg-gray-800 hover:text-white'
      }`}
    >
      <div className="flex items-center space-x-3">
        <Icon size={20} />
        <span className="font-medium">{label}</span>
      </div>
      <div className="flex items-center space-x-2">
        {badge > 0 && <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${activeTab === id ? 'bg-white text-indigo-600' : 'bg-indigo-600'}`}>{badge}</span>}
        {(id === 'list' || id === 'settings' || id === 'archived') && savedPassword && !isAuthenticated && <Lock size={12} className="opacity-40" />}
      </div>
    </button>
  );

  return (
    <div className="flex h-screen bg-black text-gray-100 overflow-hidden font-sans select-none">
      {/* 桌面側邊欄 */}
      <aside className="hidden md:flex flex-col w-64 bg-gray-950 border-r border-gray-800 p-6">
        <div className="flex items-center space-x-3 mb-10">
          <div className="bg-indigo-600 p-2 rounded-xl text-white shadow-lg shadow-indigo-600/30">
            <Receipt size={24} />
          </div>
          <span className="text-xl font-bold tracking-tight italic">智付會計</span>
        </div>
        
        <nav className="flex-1 space-y-2">
          <SidebarItem icon={LayoutDashboard} label="儀表板" id="dashboard" />
          <SidebarItem icon={Inbox} label="待核銷發票" id="list" badge={invoices.filter(i => i.status === 'pending').length} />
          <SidebarItem icon={Archive} label="已核銷歸檔" id="archived" />
          <SidebarItem icon={SettingsIcon} label="系統設定" id="settings" />
        </nav>

        <div className="mt-auto pt-6 border-t border-gray-800 text-[10px] text-gray-600">
           <p className="mb-1">用戶識別：{user?.uid.substring(0, 12)}...</p>
           <p>版本：1.0.2 (Test Build)</p>
        </div>
      </aside>

      {/* 主介面內容 */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <header className="h-16 bg-gray-950/50 backdrop-blur-md border-b border-gray-800 flex items-center justify-between px-4 md:px-8">
          <button className="md:hidden p-2 text-gray-400" onClick={() => setIsMobileMenuOpen(true)}>
            <Menu size={24} />
          </button>
          
          <div className="flex-1 max-w-xl mx-4">
             <div className="relative group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={16} />
              <input 
                type="text" 
                placeholder="搜尋發票或廠商..." 
                className="w-full bg-gray-900 border border-gray-800 rounded-xl py-1.5 pl-9 pr-4 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center space-x-3">
             {isAuthenticated && savedPassword && (
               <button onClick={() => setIsAuthenticated(false)} className="p-2 text-gray-500 hover:text-white" title="手動加鎖"><Lock size={18} /></button>
             )}
             <button onClick={handleSyncGovData} disabled={syncing} className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2">
                <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                <span>{syncing ? '同步中' : '同步'}</span>
              </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          {needsAuth ? (
             <div className="h-full flex flex-col items-center justify-center animate-in fade-in zoom-in-95 duration-300">
                <div className="bg-gray-900 border border-gray-800 p-8 rounded-[2rem] w-full max-w-sm text-center space-y-6 shadow-2xl">
                  <KeyRound size={48} className="mx-auto text-indigo-500 opacity-80" />
                  <h2 className="text-xl font-bold">請輸入解鎖密碼</h2>
                  <form onSubmit={handleVerifyPassword} className="space-y-4">
                    <input type="password" autoFocus placeholder="••••••" className={`w-full bg-black border ${authError ? 'border-red-500' : 'border-gray-800'} rounded-xl px-4 py-3 text-center text-2xl tracking-[0.4em] outline-none`} value={passwordInput} onChange={(e) => setPasswordInput(e.target.value)} />
                    <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold">解鎖</button>
                  </form>
                  <button onClick={() => setActiveTab('dashboard')} className="text-xs text-gray-500 hover:text-gray-300">返回首頁</button>
                </div>
             </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      { label: "本月報帳金額", value: stats.total, icon: Receipt, color: "blue" },
                      { label: "待處理單據", value: stats.pending, icon: Inbox, color: "amber" },
                      { label: "預估可扣抵稅額", value: stats.taxes, icon: CheckCircle2, color: "emerald" }
                    ].map((card, i) => (
                      <div key={i} className="bg-gray-900 p-5 rounded-2xl border border-gray-800/50">
                        <div className={`p-2 w-fit rounded-lg mb-3 bg-${card.color}-500/10 text-${card.color}-500`}><card.icon size={20} /></div>
                        <h3 className="text-gray-500 text-xs font-medium">{card.label}</h3>
                        <p className="text-2xl font-black mt-1">NT$ {card.value.toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                  <div className="bg-gray-900 rounded-2xl border border-gray-800 overflow-hidden">
                    <div className="p-4 border-b border-gray-800 text-xs font-bold text-gray-400">最新帳務活動</div>
                    <table className="w-full text-left">
                      <tbody className="divide-y divide-gray-800/50">
                        {invoices.slice(0, 8).map(inv => (
                          <tr key={inv.id} className="text-xs hover:bg-gray-800/20">
                            <td className="px-4 py-3 text-gray-500 font-mono">{inv.date}</td>
                            <td className="px-4 py-3 font-semibold">{inv.sellerName}</td>
                            <td className="px-4 py-3 text-right font-black">NT$ {inv.amount.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'list' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center mb-2">
                    <h1 className="text-xl font-bold italic">待核銷 Inbox</h1>
                    <button onClick={() => setShowAddModal(true)} className="bg-indigo-600/10 border border-indigo-500/30 text-indigo-400 px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2">
                      <PlusCircle size={14} /> 錄入單據
                    </button>
                  </div>
                  {pendingInvoices.map((inv) => (
                    <div key={inv.id} className="bg-gray-900 p-4 rounded-2xl border border-gray-800 flex justify-between items-center group">
                      <div className="flex gap-4">
                        <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500 h-fit"><Clock size={20} /></div>
                        <div>
                          <p className="font-bold text-gray-200">{inv.sellerName}</p>
                          <p className="text-[10px] text-gray-500 font-mono">{inv.invNum} • {inv.date}</p>
                          {inv.note && <p className="text-[10px] text-gray-400 mt-1 italic">"{inv.note}"</p>}
                        </div>
                      </div>
                      <div className="text-right flex items-center gap-4">
                        <div>
                          <p className="font-black text-white text-lg font-mono">NT$ {inv.amount.toLocaleString()}</p>
                          <p className="text-[9px] text-gray-600 uppercase tracking-widest">{inv.category}</p>
                        </div>
                        <button onClick={() => updateStatus(inv.id, 'approved')} className="p-2.5 bg-emerald-600 rounded-lg text-white shadow-lg"><CheckCircle2 size={18} /></button>
                      </div>
                    </div>
                  ))}
                  {pendingInvoices.length === 0 && <p className="text-center py-20 text-gray-600 italic">目前沒有待核銷發票</p>}
                </div>
              )}

              {activeTab === 'archived' && (
                <div className="space-y-4">
                  <h1 className="text-xl font-bold italic mb-4">已核銷存檔</h1>
                  {archivedInvoices.map((inv) => (
                    <div key={inv.id} className="bg-gray-950 p-4 rounded-2xl border border-gray-800/50 flex justify-between items-center opacity-70 grayscale-[0.5] hover:opacity-100 hover:grayscale-0 transition-all">
                      <div className="flex gap-4">
                        <div className="p-3 rounded-xl bg-indigo-500/10 text-indigo-400 h-fit"><Archive size={20} /></div>
                        <div>
                          <p className="font-bold text-gray-400">{inv.sellerName}</p>
                          <p className="text-[10px] text-gray-600 font-mono">{inv.invNum} • {inv.date}</p>
                        </div>
                      </div>
                      <div className="text-right flex items-center gap-4">
                        <p className="font-black text-gray-400 text-lg font-mono">NT$ {inv.amount.toLocaleString()}</p>
                        <button onClick={() => updateStatus(inv.id, 'pending')} className="p-2 bg-gray-900 border border-gray-800 text-gray-500 hover:text-amber-500"><RotateCcw size={16} /></button>
                      </div>
                    </div>
                  ))}
                  {archivedInvoices.length === 0 && <p className="text-center py-20 text-gray-600 italic">歸檔區目前無資料</p>}
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="max-w-xl mx-auto space-y-6 animate-in fade-in">
                  <h1 className="text-2xl font-bold italic flex items-center gap-2"><SettingsIcon className="text-indigo-500" /> 設定中心</h1>
                  <form onSubmit={handleSaveSettings} className="space-y-4">
                    <div className="bg-gray-900 p-6 rounded-3xl border border-gray-800 space-y-4">
                      <p className="text-[10px] font-bold text-indigo-500 tracking-widest uppercase">安全性設定</p>
                      <input type="text" placeholder="管理者解鎖密碼" className="w-full bg-black border border-gray-800 rounded-xl px-4 py-3 text-sm" value={settings.appPassword} onChange={e => setSettings({...settings, appPassword: e.target.value})} />
                    </div>
                    <div className="bg-gray-900 p-6 rounded-3xl border border-gray-800 space-y-4">
                      <p className="text-[10px] font-bold text-gray-500 tracking-widest uppercase">公司資訊</p>
                      <input type="text" placeholder="公司統編" className="w-full bg-black border border-gray-800 rounded-xl px-4 py-2 text-sm" value={settings.companyTaxId} onChange={e => setSettings({...settings, companyTaxId: e.target.value})} />
                      <input type="text" placeholder="載具編號 (/ABC+123)" className="w-full bg-black border border-gray-800 rounded-xl px-4 py-2 text-sm font-mono" value={settings.carrierId} onChange={e => setSettings({...settings, carrierId: e.target.value})} />
                    </div>
                    <button type="submit" className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold shadow-xl active:scale-95 transition-all">{saveLoading ? '儲存中...' : '儲存變更'}</button>
                  </form>
                </div>
              )}
            </>
          )}
        </div>

        {/* 新增彈窗 */}
        {showAddModal && (
          <div className="fixed inset-0 z-[200] bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-gray-950 border border-gray-800 w-full max-w-md rounded-[2.5rem] shadow-2xl p-8 space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-xl font-bold italic">手動錄入單據</h2>
                <button onClick={() => setShowAddModal(false)}><X /></button>
              </div>
              <form onSubmit={handleManualAdd} className="space-y-4">
                <input required placeholder="賣方廠商名稱" className="w-full bg-black border border-gray-800 rounded-xl px-4 py-3 text-sm" value={newInvoice.sellerName} onChange={e => setNewInvoice({...newInvoice, sellerName: e.target.value})} />
                <input required placeholder="發票號碼" className="w-full bg-black border border-gray-800 rounded-xl px-4 py-3 text-sm font-mono" value={newInvoice.invNum} onChange={e => setNewInvoice({...newInvoice, invNum: e.target.value})} />
                <div className="grid grid-cols-2 gap-4">
                  <input required type="date" className="bg-black border border-gray-800 rounded-xl px-3 py-3 text-xs" value={newInvoice.date} onChange={e => setNewInvoice({...newInvoice, date: e.target.value})} />
                  <select className="bg-black border border-gray-800 rounded-xl px-3 py-3 text-xs" value={newInvoice.category} onChange={e => setNewInvoice({...newInvoice, category: e.target.value})}>
                    <option>庶務費</option><option>交通費</option><option>交際費</option><option>文具用品</option>
                  </select>
                </div>
                <input required type="number" placeholder="金額 (含稅)" className="w-full bg-black border border-indigo-500/50 rounded-xl px-4 py-4 text-2xl font-black text-indigo-400 font-mono" value={newInvoice.amount} onChange={e => setNewInvoice({...newInvoice, amount: e.target.value})} />
                <textarea placeholder="報帳用途說明..." className="w-full bg-black border border-gray-800 rounded-xl px-4 py-3 text-sm h-20" value={newInvoice.note} onChange={e => setNewInvoice({...newInvoice, note: e.target.value})} />
                <button type="submit" className="w-full bg-indigo-600 text-white py-4 rounded-xl font-bold shadow-lg">確認儲存</button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}