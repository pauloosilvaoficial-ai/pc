import React, { useState, useEffect, useMemo } from 'react';
import { User, UserRole, Product, Sale, ViewState, Activity } from './types';
import { geminiService } from './services/geminiService';

const DEFAULT_ADMIN: User = { 
  id: 'root-001', 
  name: 'Admin Shopsilva', 
  email: 'admin@shopsilva.com', 
  role: UserRole.ROOT, 
  active: true 
};

const INITIAL_PRODUCTS: Product[] = [
  { id: '101', name: 'Smartphone Alpha', description: 'Potência e elegância', category: 'Eletrônicos', price: 2500, stock: 15, minStockAlert: 5, imageUrl: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400' },
  { id: '102', name: 'Notebook Pro', description: 'Performance profissional', category: 'Informática', price: 5800, stock: 8, minStockAlert: 3, imageUrl: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=400' },
];

type AuthStep = 'IDLE' | 'GOOGLE_SELECT' | 'PASSWORD_SET' | 'PASSWORD_VERIFY';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('shopsilva_session');
    return saved ? JSON.parse(saved) : null;
  });
  
  const [authStep, setAuthStep] = useState<AuthStep>('IDLE');
  const [authIntent, setAuthIntent] = useState<UserRole | null>(null);
  const [tempUser, setTempUser] = useState<User | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');

  const [users, setUsers] = useState<User[]>(() => {
    const saved = localStorage.getItem('shopsilva_team');
    return saved ? JSON.parse(saved) : [DEFAULT_ADMIN];
  });

  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem('shopsilva_inventory');
    return saved ? JSON.parse(saved) : INITIAL_PRODUCTS;
  });

  const [sales, setSales] = useState<Sale[]>(() => {
    const saved = localStorage.getItem('shopsilva_sales');
    return saved ? JSON.parse(saved) : [];
  });

  const [activities, setActivities] = useState<Activity[]>(() => {
    const saved = localStorage.getItem('shopsilva_activities');
    return saved ? JSON.parse(saved) : [];
  });

  const [currentView, setCurrentView] = useState<ViewState>('DASHBOARD');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [aiInsight, setAiInsight] = useState<string>('Sincronizando feed em tempo real...');

  useEffect(() => { localStorage.setItem('shopsilva_team', JSON.stringify(users)); }, [users]);
  useEffect(() => { localStorage.setItem('shopsilva_inventory', JSON.stringify(products)); }, [products]);
  useEffect(() => { localStorage.setItem('shopsilva_sales', JSON.stringify(sales)); }, [sales]);
  useEffect(() => { localStorage.setItem('shopsilva_activities', JSON.stringify(activities)); }, [activities]);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('shopsilva_session', JSON.stringify(currentUser));
      geminiService.getInventoryInsights(products).then(setAiInsight);
    } else {
      localStorage.removeItem('shopsilva_session');
    }
  }, [currentUser, products]);

  // Função para logar atividades (Monitoramento em tempo real)
  const logActivity = (type: Activity['type'], action: string, details: string, user: User) => {
    const newActivity: Activity = {
      id: `act-${Date.now()}`,
      timestamp: new Date().toISOString(),
      userId: user.id,
      userName: user.name,
      type,
      action,
      details
    };
    setActivities(prev => [newActivity, ...prev].slice(0, 50));
  };

  const handleStartLogin = (role: UserRole) => {
    setAuthIntent(role);
    setAuthStep('GOOGLE_SELECT');
  };

  const handleSelectGoogleAccount = (email: string) => {
    setIsAuthenticating(true);
    setTimeout(() => {
      let selectedUser = users.find(u => u.email === email);
      if (authIntent === UserRole.ROOT) {
        if (!selectedUser && email === DEFAULT_ADMIN.email) selectedUser = DEFAULT_ADMIN;
        else if (!selectedUser || selectedUser.role !== UserRole.ROOT) {
          alert("Acesso restrito a Administradores.");
          setIsAuthenticating(false);
          return;
        }
      } else {
        if (!selectedUser) {
          alert("Conta Vendedor não autorizada.");
          setIsAuthenticating(false);
          return;
        }
      }
      setTempUser(selectedUser);
      setIsAuthenticating(false);
      setAuthStep(selectedUser.password ? 'PASSWORD_VERIFY' : 'PASSWORD_SET');
    }, 1200);
  };

  const handleAuthAction = () => {
    if (!tempUser) return;
    if (authStep === 'PASSWORD_SET') {
      if (passwordInput.length < 4) return alert("Mínimo 4 dígitos.");
      const updatedUser = { ...tempUser, password: passwordInput };
      setUsers(prev => prev.map(u => u.id === updatedUser.id ? updatedUser : u));
      setCurrentUser(updatedUser);
      logActivity('LOGIN', 'Primeiro Acesso', 'Senha master configurada e conta ativada', updatedUser);
    } else {
      if (passwordInput === tempUser.password) {
        setCurrentUser(tempUser);
        logActivity('LOGIN', 'Sessão Iniciada', `Login via Google Account (${tempUser.role})`, tempUser);
      } else {
        return alert("Senha incorreta.");
      }
    }
    setAuthStep('IDLE');
    setTempUser(null);
    setPasswordInput('');
  };

  // BOTÃO DESCONECTAR (CORREÇÃO PARA VOLTAR AO INÍCIO)
  const handleLogout = () => {
    if (currentUser && confirm('Encerrar sua sessão de monitoramento?')) {
      logActivity('LOGOUT', 'Sessão Encerrada', 'Usuário desconectou manualmente', currentUser);
      setCurrentUser(null);
      setAuthStep('IDLE'); // Volta para a aba de botões Administrador/Vendedor
      setTempUser(null);
      setPasswordInput('');
      setCurrentView('DASHBOARD');
    }
  };

  const handleCreateSale = (productId: string, qty: number) => {
    const p = products.find(prod => prod.id === productId);
    if (!p || p.stock < qty) return alert('Estoque insuficiente.');
    const newSale: Sale = {
      id: `sale-${Date.now()}`,
      date: new Date().toISOString(),
      items: [{ productId, name: p.name, quantity: qty, priceAtSale: p.price }],
      total: p.price * qty,
      userId: currentUser?.id || 'sys'
    };
    setProducts(prev => prev.map(prod => prod.id === productId ? { ...prod, stock: prod.stock - qty } : prod));
    setSales(prev => [newSale, ...prev]);
    if (currentUser) {
      logActivity('SALE', 'Nova Venda', `Faturado R$ ${(p.price * qty).toFixed(2)} em ${p.name}`, currentUser);
    }
    alert('Venda registrada e monitorada.');
  };

  const stats = useMemo(() => ({
    total: products.reduce((acc, p) => acc + (p.price * p.stock), 0),
    alerts: products.filter(p => p.stock <= p.minStockAlert).length,
    revenue: sales.reduce((acc, s) => acc + s.total, 0)
  }), [products, sales]);

  // Fix: Added filteredProducts useMemo to resolve the reference error on line 342
  const filteredProducts = useMemo(() => {
    const query = searchQuery.toLowerCase();
    return products.filter(p =>
      p.name.toLowerCase().includes(query) ||
      p.category.toLowerCase().includes(query) ||
      p.description.toLowerCase().includes(query)
    );
  }, [products, searchQuery]);

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 font-['Inter'] relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-[500px] h-[500px] bg-indigo-600/10 blur-[120px] rounded-full animate-pulse"></div>
        <div className="w-full max-w-md bg-white rounded-[40px] shadow-2xl p-12 text-center relative z-10 border border-slate-100">
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl mx-auto mb-6 flex items-center justify-center shadow-xl shadow-indigo-100">
             <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A10.003 10.003 0 0012 20a10.003 10.003 0 006.235-2.139l.055.09M12 11a10 10 0 110-20 10 10 0 010 20zm0 0V3" /></svg>
          </div>
          <h1 className="text-3xl font-black text-slate-900 mb-2">SHOPSILVA</h1>
          <p className="text-slate-400 font-bold uppercase tracking-widest text-[9px] mb-10">Real-Time Sync Platform</p>

          {authStep === 'IDLE' && (
            <div className="space-y-4">
              <button onClick={() => handleStartLogin(UserRole.ROOT)} className="w-full flex items-center justify-between bg-slate-900 text-white p-6 rounded-[24px] font-bold hover:bg-slate-800 transition-all active:scale-95 shadow-lg group">
                <span className="flex items-center"><svg className="w-5 h-5 mr-3 opacity-50" fill="currentColor" viewBox="0 0 24 24"><path d="M12.48 10.92v3.28h7.84c-.24 1.84-.908 3.152-1.928 4.176-1.224 1.224-3.136 2.52-6.52 2.52-5.4 0-9.756-4.38-9.756-9.756s4.356-9.756 9.756-9.756c3.072 0 5.4 1.2 7.152 2.856l2.328-2.328C19.296 1.128 16.32 0 12.48 0 5.58 0 0 5.58 0 12.48s5.58 12.48 12.48 12.48c3.744 0 6.576-1.224 8.76-3.504 2.256-2.256 2.976-5.424 2.976-7.92 0-.768-.072-1.512-.192-2.208h-11.52z"/></svg> Administrador</span>
                <svg className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" strokeWidth={3} /></svg>
              </button>
              <button onClick={() => handleStartLogin(UserRole.EMPLOYEE)} className="w-full bg-slate-100 text-slate-700 p-6 rounded-[24px] font-bold hover:bg-slate-200 transition-all active:scale-95">Vendedor</button>
            </div>
          )}

          {(authStep === 'PASSWORD_SET' || authStep === 'PASSWORD_VERIFY') && (
            <div className="space-y-6 animate-in zoom-in duration-300">
              <div className="p-4 bg-indigo-50 rounded-2xl flex items-center space-x-3">
                 <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold">{tempUser?.name[0]}</div>
                 <p className="text-[11px] font-black text-indigo-700 truncate flex-1 text-left">{tempUser?.email}</p>
              </div>
              <h2 className="text-xl font-black text-slate-900">{authStep === 'PASSWORD_SET' ? 'Nova Senha Master' : 'Autenticação Exigida'}</h2>
              <input type="password" placeholder="••••" value={passwordInput} onChange={(e) => setPasswordInput(e.target.value)} className="w-full text-center py-5 bg-slate-100 rounded-2xl font-black text-3xl tracking-[0.5em] focus:ring-2 focus:ring-indigo-600 border-0" autoFocus />
              <button onClick={handleAuthAction} className="w-full py-5 bg-indigo-600 text-white rounded-3xl font-black uppercase text-xs shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all">Confirmar e Entrar</button>
              <button onClick={() => { setAuthStep('IDLE'); setTempUser(null); setPasswordInput(''); }} className="text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-600">Voltar</button>
            </div>
          )}

          {isAuthenticating && (
            <div className="mt-8 flex flex-col items-center">
              <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3"></div>
              <p className="text-[10px] font-black text-indigo-600 uppercase">Consultando Cloud Shopsilva...</p>
            </div>
          )}
        </div>

        {authStep === 'GOOGLE_SELECT' && (
          <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-sm rounded-[32px] shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
              <div className="p-8 text-center border-b border-slate-50">
                <h3 className="font-black text-lg">Selecione uma conta</h3>
                <p className="text-xs text-slate-400">para prosseguir no SHOPSILVA</p>
              </div>
              <div className="max-h-60 overflow-y-auto">
                {[...users, { email: 'guest@google.com', name: 'Nova Conta', id: 'new' }].map((u, i) => (
                  <button key={i} onClick={() => handleSelectGoogleAccount(u.email)} className="w-full p-6 flex items-center hover:bg-slate-50 border-b border-slate-50 transition-colors">
                    <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center font-bold text-indigo-600 mr-4">{u.name[0]}</div>
                    <div className="text-left overflow-hidden">
                      <p className="text-sm font-bold truncate">{u.name}</p>
                      <p className="text-xs text-slate-400 truncate">{u.email}</p>
                    </div>
                  </button>
                ))}
              </div>
              <div className="p-4 text-center bg-slate-50"><button onClick={() => setAuthStep('IDLE')} className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Cancelar</button></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50/50 font-['Inter']">
      <aside className={`bg-slate-950 text-white transition-all duration-300 ${isSidebarOpen ? 'w-72' : 'w-24'} flex flex-col z-40`}>
        <div className="p-8 flex items-center justify-between border-b border-white/5">
          {isSidebarOpen && <h1 className="text-xl font-black tracking-tighter bg-gradient-to-r from-white to-slate-500 bg-clip-text text-transparent">SHOPSILVA</h1>}
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 hover:bg-slate-900 rounded-xl transition-colors"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg></button>
        </div>
        <nav className="flex-1 p-4 space-y-2 mt-8">
          <button onClick={() => setCurrentView('DASHBOARD')} className={`w-full flex items-center space-x-4 px-5 py-4 rounded-2xl ${currentView === 'DASHBOARD' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-white'}`}>
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
             {isSidebarOpen && <span className="font-bold text-sm">Dashboard</span>}
          </button>
          <button onClick={() => setCurrentView('INVENTORY')} className={`w-full flex items-center space-x-4 px-5 py-4 rounded-2xl ${currentView === 'INVENTORY' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-white'}`}>
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
             {isSidebarOpen && <span className="font-bold text-sm">Estoque</span>}
          </button>
          <button onClick={() => setCurrentView('SALES')} className={`w-full flex items-center space-x-4 px-5 py-4 rounded-2xl ${currentView === 'SALES' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-white'}`}>
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
             {isSidebarOpen && <span className="font-bold text-sm">Vendas PDV</span>}
          </button>
          {currentUser.role === UserRole.ROOT && (
            <button onClick={() => setCurrentView('USERS')} className={`w-full flex items-center space-x-4 px-5 py-4 rounded-2xl ${currentView === 'USERS' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-white'}`}>
               <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
               {isSidebarOpen && <span className="font-bold text-sm">Monitor Live</span>}
            </button>
          )}
        </nav>
        <div className="p-6 border-t border-white/5 bg-slate-900/40">
          <div className="flex items-center space-x-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black shadow-lg">{currentUser.name[0]}</div>
            {isSidebarOpen && <div className="flex-1 min-w-0"><p className="text-sm font-black truncate text-white">{currentUser.name.toUpperCase()}</p><p className="text-[9px] text-slate-500 font-bold uppercase">{currentUser.role}</p></div>}
          </div>
          <button onClick={handleLogout} className="w-full py-4 bg-red-500/10 text-red-400 rounded-xl text-[10px] font-black uppercase tracking-widest border border-red-500/20 hover:bg-red-500 hover:text-white transition-all shadow-lg active:scale-95">Desconectar Senha</button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-24 bg-white border-b border-slate-100 flex items-center justify-between px-12 z-30">
          <div className="flex-1 max-w-lg"><input type="text" placeholder="Pesquisar ecossistema..." className="w-full pl-6 pr-6 py-4 bg-slate-100/50 border-0 rounded-2xl focus:ring-2 focus:ring-indigo-600 font-medium text-sm" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} /></div>
          <div className="flex items-center space-x-4">
             <div className="flex items-center space-x-2 mr-6"><div className="w-2 h-2 bg-emerald-500 rounded-full animate-ping"></div><span className="text-[10px] font-black uppercase text-slate-400">Sync Ativo</span></div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-12 bg-slate-50/50">
          {currentView === 'DASHBOARD' && (
            <div className="space-y-12 animate-in fade-in duration-700">
               <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="bg-white p-10 rounded-[32px] shadow-sm border border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Volume em Estoque</p>
                    <p className="text-4xl font-black text-slate-900 tracking-tighter">R$ {stats.total.toLocaleString()}</p>
                  </div>
                  <div className="bg-white p-10 rounded-[32px] shadow-sm border border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Vendas Hoje</p>
                    <p className="text-4xl font-black text-emerald-600 tracking-tighter">R$ {stats.revenue.toLocaleString()}</p>
                  </div>
                  <div className="bg-white p-10 rounded-[32px] shadow-sm border border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Logs de Atividade</p>
                    <p className="text-4xl font-black text-indigo-600 tracking-tighter">{activities.length}</p>
                  </div>
               </div>
               <div className="bg-slate-900 rounded-[40px] p-12 text-white relative overflow-hidden shadow-2xl">
                  <h2 className="text-xl font-black mb-4 flex items-center"><svg className="w-6 h-6 mr-3 text-indigo-400" fill="currentColor" viewBox="0 0 20 20"><path d="M11 3a1 1 0 10-2 0v1a1 1 0 102 0V3zM15.657 5.757a1 1 0 00-1.414-1.414l-.707.707a1 1 0 001.414 1.414l.707-.707zM18 10a1 1 0 01-1 1h-1a1 1 0 110-2h1a1 1 0 011 1zM5.05 6.464A1 1 0 106.464 5.05l-.707-.707a1 1 0 00-1.414 1.414l.707.707zM5 10a1 1 0 01-1 1H3a1 1 0 110-2h1a1 1 0 011 1zM8 16v-1a1 1 0 10-2 0v1a1 1 0 102 0z" /></svg> Monitor Inteligente Shopsilva</h2>
                  <p className="text-slate-300 text-xl font-light italic leading-relaxed">"{aiInsight}"</p>
               </div>
            </div>
          )}

          {currentView === 'USERS' && currentUser.role === UserRole.ROOT && (
            <div className="space-y-10 animate-in slide-in-from-bottom-6 duration-500">
               <div className="bg-white rounded-[40px] shadow-xl border border-slate-100 overflow-hidden">
                  <div className="p-10 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
                    <div><h2 className="text-2xl font-black text-slate-900">Monitor Live de Atividades</h2><p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Reconhecimento em tempo real das ações da equipe</p></div>
                    <button onClick={() => setIsUserModalOpen(true)} className="bg-indigo-600 text-white px-8 py-4 rounded-2xl font-black text-[10px] uppercase shadow-lg hover:bg-indigo-700 transition-all">Autorizar Novo Vendedor</button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                       <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest">
                          <tr><th className="px-10 py-6">Vendedor</th><th className="px-10 py-6">Ação Realizada</th><th className="px-10 py-6">Timestamp</th><th className="px-10 py-6">Status</th></tr>
                       </thead>
                       <tbody className="divide-y divide-slate-50">
                          {activities.map(act => (
                            <tr key={act.id} className="hover:bg-indigo-50/30 transition-all animate-in fade-in slide-in-from-left-2">
                               <td className="px-10 py-8"><div className="flex items-center space-x-4"><div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center font-black">{act.userName[0]}</div><div><p className="text-sm font-black text-slate-900">{act.userName}</p></div></div></td>
                               <td className="px-10 py-8"><div><p className={`text-xs font-black uppercase tracking-widest mb-1 ${act.type === 'SALE' ? 'text-emerald-600' : 'text-indigo-600'}`}>{act.action}</p><p className="text-sm text-slate-500">{act.details}</p></div></td>
                               <td className="px-10 py-8"><span className="text-xs font-bold text-slate-400">{new Date(act.timestamp).toLocaleTimeString()} - {new Date(act.timestamp).toLocaleDateString()}</span></td>
                               <td className="px-10 py-8"><span className="px-3 py-1 bg-emerald-100 text-emerald-600 rounded-full text-[9px] font-black uppercase">Sincronizado</span></td>
                            </tr>
                          ))}
                          {activities.length === 0 && <tr><td colSpan={4} className="text-center py-20 text-slate-300 font-black uppercase text-xs tracking-widest">Nenhuma atividade detectada no ecossistema</td></tr>}
                       </tbody>
                    </table>
                  </div>
               </div>
            </div>
          )}

          {currentView === 'INVENTORY' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
              {filteredProducts.map(p => (
                <div key={p.id} className="bg-white rounded-[32px] shadow-sm border border-slate-100 overflow-hidden group hover:shadow-2xl transition-all duration-500">
                  <div className="h-56 relative overflow-hidden">
                    <img src={p.imageUrl} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                    <div className="absolute top-4 left-4 bg-white/90 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">{p.stock} un</div>
                  </div>
                  <div className="p-8">
                    <h3 className="text-lg font-black text-slate-900 mb-2 truncate">{p.name}</h3>
                    <p className="text-2xl font-black text-indigo-600 mb-6">R$ {p.price.toLocaleString()}</p>
                    <div className="flex space-x-2">
                       <button onClick={() => { setEditingProduct(p); setIsProductModalOpen(true); }} className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-200">Editar</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {currentView === 'SALES' && (
             <div className="max-w-2xl mx-auto bg-white rounded-[48px] shadow-2xl border border-slate-50 p-16 mt-10">
                <div className="text-center mb-12"><h2 className="text-3xl font-black text-slate-900 tracking-tight">Terminal PDV</h2><p className="text-[10px] font-black text-slate-400 uppercase tracking-[3px] mt-2">Venda Reconhecida via Monitor</p></div>
                <div className="space-y-8">
                   <select id="p-sale" className="w-full bg-slate-100/50 border-0 rounded-2xl px-6 py-5 font-bold focus:ring-2 focus:ring-indigo-600 appearance-none">
                      <option value="">Selecionar item...</option>
                      {products.filter(p => p.stock > 0).map(p => (<option key={p.id} value={p.id}>{p.name.toUpperCase()} (R$ {p.price.toFixed(2)})</option>))}
                   </select>
                   <input id="q-sale" type="number" min="1" defaultValue="1" className="w-full bg-slate-100/50 border-0 rounded-2xl px-6 py-5 font-black text-2xl focus:ring-2 focus:ring-indigo-600" />
                   <button onClick={() => {
                      const pid = (document.getElementById('p-sale') as HTMLSelectElement).value;
                      const q = parseInt((document.getElementById('q-sale') as HTMLInputElement).value);
                      if (!pid) return alert('Selecione um produto.');
                      handleCreateSale(pid, q);
                    }} className="w-full py-6 bg-indigo-600 text-white rounded-3xl font-black uppercase tracking-widest shadow-2xl shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95">Efetuar Venda Monitorada</button>
                </div>
             </div>
          )}
        </div>
      </main>

      {/* MODAL USUÁRIO */}
      {isUserModalOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
           <div className="bg-white w-full max-w-md rounded-[40px] shadow-2xl p-10 animate-in slide-in-from-top-4 duration-300">
              <h2 className="text-xl font-black text-slate-900 mb-8 uppercase tracking-tight">Autorizar Membro Google</h2>
              <form className="space-y-6" onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const newUser = { name: f.get('name') as string, email: f.get('email') as string, role: f.get('role') as UserRole };
                const id = `user-${Date.now()}`;
                const addedUser: User = { ...newUser, id, active: true };
                setUsers(prev => [...prev, addedUser]);
                if (currentUser) logActivity('EDIT', 'Novo Membro', `Autorizado acesso para ${addedUser.name}`, currentUser);
                setIsUserModalOpen(false);
                alert('Membro autorizado para login.');
              }}>
                <input name="name" required placeholder="NOME DO PROFISSIONAL" className="w-full bg-slate-100 border-0 rounded-2xl px-6 py-4 font-bold" />
                <input name="email" type="email" required placeholder="E-MAIL GOOGLE" className="w-full bg-slate-100 border-0 rounded-2xl px-6 py-4 font-bold" />
                <select name="role" required className="w-full bg-slate-100 border-0 rounded-2xl px-6 py-4 font-bold">
                   <option value={UserRole.EMPLOYEE}>Vendedor Operacional</option>
                   <option value={UserRole.ROOT}>Administrador</option>
                </select>
                <div className="pt-6 flex space-x-4">
                   <button type="button" onClick={() => setIsUserModalOpen(false)} className="flex-1 py-4 text-[10px] font-black text-slate-400 uppercase">Cancelar</button>
                   <button type="submit" className="flex-1 py-4 bg-indigo-600 text-white text-[10px] font-black uppercase rounded-2xl shadow-xl shadow-indigo-100">Confirmar</button>
                </div>
              </form>
           </div>
        </div>
      )}
    </div>
  );
};

export default App;