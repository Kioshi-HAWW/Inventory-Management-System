"use client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ThemeToggle from "@/components/theme-toggle";
import { useSidebarDrawer } from "@/components/use-drawer";
import { Activity, ArrowUpRight, Bell, BriefcaseBusiness, ChartNoAxesCombined, ChevronDown, CircleHelp, FileText, LayoutDashboard, LogOut, Menu, Package, Plus, Search, Settings, ShoppingCart, Users, X, Zap } from "lucide-react";

type Props = { user:{email:string;name:string;role:string}; stats:{products:number;projects:number;invoices:number;stockValue:number;revenue:number;outstanding:number}; alerts:{id:string;name:string;current_stock:number;minimum_stock:number;unit:string}[] };
const money=(n:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(n);
const nav = [
  { label: "Overview", icon: LayoutDashboard, href: "/dashboard", active: true },
  { label: "Inventory", icon: Package, href: "/dashboard/inventory", active: false },
  { label: "Purchases", icon: ShoppingCart, href: "/dashboard/inventory/purchases", active: false },
  { label: "Projects & work", icon: BriefcaseBusiness, href: "/dashboard/projects", active: false },
  { label: "Customers", icon: Users, href: "/dashboard/customers", active: false },
  { label: "Invoices", icon: FileText, href: "/dashboard/invoices", active: false },
  { label: "Reports", icon: ChartNoAxesCombined, href: null, active: false }
];
export default function DashboardShell({user,stats,alerts}:Props){
 const drawer = useSidebarDrawer();
 const router = useRouter();
 async function signOut(){drawer.close();const supabase=createClient();await supabase.auth.signOut();router.push("/login");router.refresh();}
 return <div className="app-shell">
  {drawer.open && <div className="sidebar-backdrop" onClick={drawer.close} aria-hidden="true" />}
  <aside id="app-sidebar" aria-label="Main navigation" className={`sidebar ${drawer.open?"open":""}`} {...drawer.touchHandlers}>
    <div className="sidebar-brand">
      <div className="brand-mark small"><Zap size={19}/></div>
      <div><strong>Icon Builders</strong><span>CONTRACTOR ERP</span></div>
      <button type="button" className="sidebar-close icon-button" onClick={drawer.close} aria-label="Close navigation menu"><X size={18}/></button>
    </div>
    <div className="workspace-label">WORKSPACE</div>
    <nav>{nav.map(item=><button key={item.label} className={`nav-item ${item.active?"selected":""}`} onClick={()=>{drawer.close();if(item.href)router.push(item.href);else alert(`${item.label} module is in the next development milestone.`);}}><item.icon size={18}/>{item.label}{item.label==="Inventory"&&<span className="nav-count">{stats.products}</span>}</button>)}</nav>
    <div className="sidebar-bottom">
      <button className="nav-item" onClick={()=>{drawer.close();alert("Settings module is coming in the next milestone.");}}><Settings size={18}/>Settings</button>
      <button className="nav-item" onClick={drawer.close}><CircleHelp size={18}/>Help & support</button>
      <div className="profile-mini"><div className="avatar">{user.name.slice(0,1).toUpperCase()}</div><div className="profile-copy"><strong>{user.name}</strong><span>{user.role}</span></div><button className="icon-button" onClick={signOut} aria-label="Sign out"><LogOut size={17}/></button></div>
    </div>
  </aside>
 <main className="main-area"><header className="topbar"><button type="button" className="mobile-menu icon-button" onClick={drawer.toggle} aria-label="Open navigation menu" aria-expanded={drawer.open} aria-controls="app-sidebar"><Menu/></button><div className="breadcrumbs">Workspace <span>/</span> <strong>Overview</strong></div><div className="top-actions"><div className="search-box"><Search size={16}/><input placeholder="Search anything..."/></div><ThemeToggle/><button className="icon-button notification" aria-label="Notifications"><Bell size={18}/><i/></button><div className="top-avatar">{user.name.slice(0,1).toUpperCase()}</div></div></header>
 <div className="content"><div className="welcome-row"><div><p className="eyebrow">SUNDAY, YOUR BUSINESS AT A GLANCE</p><h1>Good to see you, {user.name.split(" ")[0]} <span>✦</span></h1><p className="muted">Here’s what’s happening with your electrical contracting business.</p></div><button className="primary-button compact" onClick={()=>router.push("/dashboard/inventory/new")}><Plus size={17}/> Add Product <ChevronDown size={15}/></button></div>
 <div className="stats-grid"><Stat title="Inventory items" value={stats.products.toLocaleString("en-IN")} detail="Products in catalogue" icon={<Package/>} tone="blue"/><Stat title="Active projects" value={String(stats.projects)} detail="Currently in progress" icon={<BriefcaseBusiness/>} tone="violet"/><Stat title="Invoice value" value={money(stats.revenue)} detail={`${stats.invoices} invoices recorded`} icon={<FileText/>} tone="green"/><Stat title="Outstanding" value={money(stats.outstanding)} detail="Invoices not fully paid" icon={<Activity/>} tone="amber"/></div>
 <div className="middle-grid"><section className="panel stock-panel"><div className="panel-heading"><div><h2>Inventory snapshot</h2><p>Current stock valuation at purchase cost</p></div><span className="period-pill">All products</span></div><div className="big-metric">{money(stats.stockValue)}</div><div className="metric-foot"><span className="positive"><ArrowUpRight size={15}/> Live database total</span><span className="muted">Based on current stock × cost price</span></div><div className="chart-placeholder"><div className="chart-bars">{[35,52,43,68,55,76,61,88,66,78,58,95].map((h,i)=><div key={i} style={{height:`${h}%`}}/>)}</div><div className="chart-labels"><span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span><span>May</span><span>Jun</span><span>Jul</span><span>Aug</span><span>Sep</span><span>Oct</span><span>Nov</span><span>Dec</span></div></div><p className="chart-note">Chart preview: historical trend reporting will be connected after transaction data is populated.</p></section>
 <section className="panel alerts-panel"><div className="panel-heading"><div><h2>Low stock alerts</h2><p>Products at or below minimum level</p></div><span className="alert-badge">{alerts.length} alerts</span></div>{alerts.length? <div className="alert-list">{alerts.map(p=><div className="alert-row" key={p.id}><div className="product-icon"><Package size={17}/></div><div className="alert-product"><strong>{p.name}</strong><span>Minimum {p.minimum_stock} {p.unit}</span></div><div className="stock-level"><strong>{p.current_stock}</strong><span>{p.unit} left</span></div></div>)}</div>:<div className="empty-state"><div className="empty-icon"><Package size={22}/></div><strong>No low-stock alerts</strong><span>Once you add products and minimum levels, alerts will appear here.</span></div>}<button className="text-link" onClick={()=>router.push("/dashboard/inventory")}>View inventory <ArrowUpRight size={15}/></button></section></div>
 <section className="panel activity-panel"><div className="panel-heading"><div><h2>Recent business activity</h2><p>Your latest purchases, material issues and invoices</p></div><button className="subtle-button">View all activity</button></div><div className="empty-activity"><div className="empty-icon"><Activity size={22}/></div><div><strong>Your activity feed is ready</strong><p>New purchases, project material issues, returns and invoices will show up here automatically.</p></div></div></section>
 <footer className="footer"><span>© {new Date().getFullYear()} Icon Builders ERP</span><span>INR · Asia/Kolkata</span></footer></div></main></div>
}
function Stat({title,value,detail,icon,tone}:{title:string;value:string;detail:string;icon:React.ReactNode;tone:string}){return <section className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><span className="stat-title">{title}</span><strong className="stat-value">{value}</strong><span className="stat-detail">{detail}</span></section>}
