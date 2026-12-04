import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ShopProvider, useShop } from './lib/shop';
import { Header, CartDrawer, TabBar } from './components/Header';
import { Footer } from './components/Footer';
import { EntryPopup } from './components/EntryPopup';
import { Home } from './pages/Home';
import { CategoryPage, CategoriesIndex } from './pages/Category';
import { ProductPage } from './pages/Product';
import { SearchPage } from './pages/Search';
import { BrandPage } from './pages/Brand';
import { CartPage } from './pages/Cart';
import { Checkout } from './pages/Checkout';
import { OrderPage } from './pages/Order';
import { Login, Register } from './pages/Auth';
import { Account } from './pages/Account';
import { ProductListPage } from './pages/ProductList';
import { RecipesIndex, RecipePage, ProviderPage } from './pages/Recipes';
import { InspirationIndex, ArticlePage } from './pages/Inspiration';
import { InfoPage } from './pages/Info';
import { NotFound } from './pages/NotFound';
import { initPixel } from './lib/pixel';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [pathname]);
  return null;
}

function Toast() {
  const { toast } = useShop();
  if (!toast) return null;
  return <div className="toast" role="status" aria-live="polite">{toast}</div>;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { cartOpen, setCartOpen } = useShop();
  useEffect(() => { initPixel(); }, []);
  return (
    <>
      <ScrollToTop />
      <Header />
      <main id="main-content">{children}</main>
      <Footer />
      <TabBar />
      {cartOpen && <CartDrawer onClose={() => setCartOpen(false)} />}
      <EntryPopup />
      <Toast />
    </>
  );
}

export function App() {
  return (
    <ShopProvider>
      <BrowserRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/categories" element={<CategoriesIndex />} />
            <Route path="/categories/*" element={<CategoryPage />} />
            <Route path="/products" element={<ProductListPage />} />
            <Route path="/products/discounts" element={<ProductListPage kind="discounts" />} />
            <Route path="/products/news" element={<ProductListPage kind="news" />} />
            <Route path="/products/*" element={<ProductPage />} />
            <Route path="/brand/*" element={<BrandPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order/*" element={<OrderPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/account/*" element={<Account />} />
            <Route path="/recipes" element={<RecipesIndex />} />
            <Route path="/recipes/providers/*" element={<ProviderPage />} />
            <Route path="/recipes/*" element={<RecipePage />} />
            <Route path="/inspiration" element={<InspirationIndex />} />
            <Route path="/inspiration/*" element={<ArticlePage />} />
            <Route path="/seasonal/*" element={<ArticlePage />} />
            <Route path="/presentkort" element={<InfoPage slug="presentkort" />} />
            <Route path="/foretag" element={<InfoPage slug="foretag" />} />
            <Route path="/villkor" element={<InfoPage slug="allmanna-villkor" />} />
            <Route path="/tillganglighet" element={<InfoPage slug="accessibility" />} />
            <Route path="/gdpr" element={<InfoPage slug="gdpr" />} />
            <Route path="/cookies" element={<InfoPage slug="cookies" />} />
            <Route path="/info/:slug" element={<InfoPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Shell>
      </BrowserRouter>
    </ShopProvider>
  );
}
