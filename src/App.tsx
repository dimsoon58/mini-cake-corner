import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { CartProvider } from "@/context/CartContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { AuthProvider } from "@/context/AuthContext";
import { trackViewItem, onAnalyticsReady } from "@/lib/analytics";

import Index from "./pages/Index";
import ProductDetail from "./pages/ProductDetail";

import Cart from "./pages/Cart";
import FAQ from "./pages/FAQ";
import Contact from "./pages/Contact";
import Checkout from "./pages/Checkout";
import CommunityPress from "./pages/CommunityPress";
import Catalog from "./pages/Catalog";
import Business from "./pages/Business";
import Printing from "./pages/Printing";
import ClientGift from "./pages/ClientGift";
import Christmas from "./pages/Christmas";
import GiftCard from "./pages/GiftCard";
import GiftCardThanks from "./pages/GiftCardThanks";
import PayOrder from "./pages/PayOrder";
import SupplementProposal from "./pages/SupplementProposal";
import Candles from "./pages/Candles";
import DotCakes from "./pages/DotCakes";
import Workshop from "./pages/Workshop";
import Inspiration from "./pages/Inspiration";
import KitBentoCake from "./pages/KitBentoCake";
import PaymentSuccess from "./pages/PaymentSuccess";
import AdminOrder from "./pages/AdminOrder";
import AdminOrders from "./pages/AdminOrders";
import AdminToday from "./pages/AdminToday";
import AdminRefunds from "./pages/AdminRefunds";
import AdminCustomers from "./pages/AdminCustomers";
import AdminTeam from "./pages/AdminTeam";
import AdminMe from "./pages/AdminMe";
import AdminWorkshops from "./pages/AdminWorkshops";
import AdminCompta from "./pages/AdminCompta";
import AdminPartners from "./pages/AdminPartners";
import AdminInfluencers from "./pages/AdminInfluencers";
import AdminGiftCards from "./pages/AdminGiftCards";
import AdminPartner from "./pages/AdminPartner";
import AdminCustomer from "./pages/AdminCustomer";
import AdminCalendar from "./pages/AdminCalendar";
import AdminEvents from "./pages/AdminEvents";
import AdminDashboard from "./pages/AdminDashboard";
import AdminProduction from "./pages/AdminProduction";
import AdminManualOrders from "./pages/AdminManualOrders";
import AdminClientOrders from "./pages/AdminClientOrders";
import AdminManualOrderEditor from "./pages/AdminManualOrderEditor";
import AdminLabels from "./pages/AdminLabels";
import WorkshopBooking from "./pages/WorkshopBooking";
import BookingConfirmation from "./pages/BookingConfirmation";
import OrderAction from "./pages/OrderAction";
import NotFound from "./pages/NotFound";
import Legal from "./pages/Legal";
import OurStory from "./pages/OurStory";
import MyOrders from "./pages/MyOrders";
import LoyaltyRewards from "./pages/LoyaltyRewards";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import AuthConfirm from "./pages/AuthConfirm";
import Account from "./pages/Account";
import Customize from "./pages/Customize";

const queryClient = new QueryClient();

// Every route change starts the new page from the very top and clears any
// stuck body pointer-events lock left behind by an abruptly closed dialog.
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.body.style.removeProperty("pointer-events");
  }, [pathname]);
  return null;
};

// SPA page_view is NOT sent from here: GA4 Enhanced Measurement ("Page
// changes based on browser history events") already emits exactly one
// page_view per React Router navigation. Adding a manual one would double
// every SPA page view. Verified in production.

// GA4 view_item — the cake/candle/kit/printing configurator pages are the
// product pages. One place, one event per navigation onto such a page.
const PRODUCT_ROUTES: Record<string, string> = {
  "/catalog": "bento_cake",
  "/dot-cakes": "dot_cakes",
  "/candles": "candles",
  "/kit-bento-cake": "diy_kit",
  "/printing": "edible_printing",
};

const ViewItemTracker = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const product = PRODUCT_ROUTES[pathname];
    if (!product) return;
    // Fires view_item once — now if consent is already granted, or the moment
    // the visitor accepts cookies while still on this page. The returned
    // cleanup cancels it on navigation, so it never fires for a page left.
    return onAnalyticsReady(() => trackViewItem(product));
  }, [pathname]);
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <LanguageProvider>
    <AuthProvider>
    <CartProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <ScrollToTop />
          <ViewItemTracker />
          <Routes>
            <Route path="/" element={<Index />} />
            
            <Route path="/cart" element={<Cart />} />
            <Route path="/community-press" element={<CommunityPress />} />
            <Route path="/business" element={<Business />} />
            <Route path="/corporate-event" element={<Business />} />
            {/* Offre « Attention client » — page cachée (aucun lien, noindex) */}
            <Route path="/attention-client" element={<ClientGift />} />
            <Route path="/catalog" element={<Catalog />} />
            <Route path="/customize" element={<Customize />} />
            <Route path="/dot-cakes" element={<DotCakes />} />
            <Route path="/candles" element={<Candles />} />
            <Route path="/printing" element={<Printing />} />
            <Route path="/noel" element={<Christmas />} />
            <Route path="/bon-cadeau" element={<GiftCard />} />
            <Route path="/bon-cadeau/merci" element={<GiftCardThanks />} />
            <Route path="/payer/:token" element={<PayOrder />} />
            <Route path="/supplement/:token" element={<SupplementProposal />} />
            <Route path="/workshop" element={<Workshop />} />
            <Route path="/workshop-booking" element={<WorkshopBooking />} />
            <Route path="/workshop-confirmation" element={<BookingConfirmation />} />
            <Route path="/kit-bento-cake" element={<KitBentoCake />} />
            <Route path="/inspiration" element={<Inspiration />} />
            <Route path="/about" element={<OurStory />} />
            <Route path="/our-story" element={<OurStory />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/payment-success" element={<PaymentSuccess />} />
            <Route path="/admin" element={<AdminToday />} />
            <Route path="/admin/orders" element={<AdminOrders />} />
            <Route path="/admin/calendar" element={<AdminCalendar />} />
            <Route path="/admin/events" element={<AdminEvents />} />
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/production" element={<AdminProduction />} />
            <Route path="/admin/client-orders" element={<AdminClientOrders />} />
            <Route path="/admin/manual-orders" element={<AdminManualOrders />} />
            <Route path="/admin/manual-orders/new" element={<AdminManualOrderEditor />} />
            <Route path="/admin/manual-orders/:id/edit" element={<AdminManualOrderEditor />} />
            <Route path="/admin/order/:id" element={<AdminOrder />} />
            <Route path="/admin/labels" element={<AdminLabels />} />
            <Route path="/admin/refunds" element={<AdminRefunds />} />
            <Route path="/admin/customers" element={<AdminCustomers />} />
            <Route path="/admin/customers/:id" element={<AdminCustomer />} />
            <Route path="/admin/team" element={<AdminTeam />} />
            <Route path="/admin/me" element={<AdminMe />} />
            <Route path="/admin/workshops" element={<AdminWorkshops />} />
            <Route path="/admin/compta" element={<AdminCompta />} />
            <Route path="/admin/partners" element={<AdminPartners />} />
            <Route path="/admin/influencers" element={<AdminInfluencers />} />
            <Route path="/admin/gift-cards" element={<AdminGiftCards />} />
            <Route path="/admin/partners/:id" element={<AdminPartner />} />
            <Route path="/order-action" element={<OrderAction />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/mentions-legales" element={<Legal doc="notice" />} />
            <Route path="/cgv" element={<Legal doc="gtc" />} />
            <Route path="/politique-de-confidentialite" element={<Legal doc="privacy" />} />
            {/* Anciennes adresses (liens déjà envoyés) : même contenu. */}
            <Route path="/legal" element={<Legal doc="notice" />} />
            <Route path="/terms-and-conditions" element={<Legal doc="gtc" />} />
            <Route path="/privacy-policy" element={<Legal doc="privacy" />} />
            <Route path="/account/orders" element={<MyOrders />} />
            <Route path="/account/rewards" element={<LoyaltyRewards />} />
            <Route path="/account" element={<Account />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/auth/confirm" element={<AuthConfirm />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          
        </BrowserRouter>
      </TooltipProvider>
    </CartProvider>
    </AuthProvider>
    </LanguageProvider>
  </QueryClientProvider>
);

export default App;
