import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Quiz from "./pages/Quiz";
import VSL from "./pages/VSL";
import Roleta from "./pages/Roleta";
import ThankYou from "./pages/ThankYou";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import Loja from "./pages/Loja";
import ProductDetails from "./pages/ProductDetails";
import Presell from "./pages/Presell";
import NotFound from "./pages/NotFound";
import Checkout from "./pages/Checkout";
import OrderReceipt from "./pages/OrderReceipt";
import Admin from "./pages/Admin";
import { CheckoutBoundary } from "./features/checkout/ErrorBoundary";
import { MetaTracker } from "./features/tracking/MetaTracker";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<VSL />} />
          <Route path="/presell" element={<Presell />} />
          <Route path="/sd" element={<Roleta />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/obrigado" element={<ThankYou />} />
          <Route path="/privacidade" element={<Privacy />} />
          <Route path="/termos" element={<Terms />} />
          <Route path="/loja" element={<Loja />} />
          <Route path="/produto/:id" element={<ProductDetails />} />
          <Route path="/checkout/:id" element={<CheckoutBoundary><Checkout /></CheckoutBoundary>} />
          <Route path="/taxa-entrega-1" element={<CheckoutBoundary><Checkout id="6" /></CheckoutBoundary>} />
          <Route path="/taxa-entrega-2" element={<CheckoutBoundary><Checkout id="7" /></CheckoutBoundary>} />
          <Route path="/taxa-entrega-3" element={<CheckoutBoundary><Checkout id="8" /></CheckoutBoundary>} />
          <Route path="/encomenda/:id" element={<CheckoutBoundary><OrderReceipt /></CheckoutBoundary>} />
          <Route path="/admin" element={<CheckoutBoundary><Admin /></CheckoutBoundary>} />
          <Route path="/auth/callback" element={<CheckoutBoundary><Admin /></CheckoutBoundary>} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        <MetaTracker />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
