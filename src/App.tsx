import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Manage from "./pages/Manage";
import Share from "./pages/Share";
import Admin from "./pages/Admin";

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/manage" element={<Manage />} />
        <Route path="/f/:id" element={<Share />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<p className="text-center">Page not found.</p>} />
      </Routes>
    </Layout>
  );
}
