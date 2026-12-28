import xiaomiLogo from "@/assets/xiaomi-logo.svg.asset.json";
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, ShoppingCart, Star, ArrowRight, Clock, Sparkles, Gift, X, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import Footer from "@/components/Footer";
import { products, Product } from "@/data/products";
import { formatStorePrice } from "@/lib/store-currency";
import confetti from "canvas-confetti";
const Loja = () => {
  const [cartCount] = useState(0);
  const [showPrizeBanner, setShowPrizeBanner] = useState(false);
  const [searchParams] = useSearchParams();
  useEffect(() => {
    const premio = searchParams.get("premio");
    if (premio === "xiaomi") {
      setShowPrizeBanner(true);

      // Trigger confetti celebration
      const duration = 3000;
      const end = Date.now() + duration;
      const frame = () => {
        confetti({
          particleCount: 4,
          angle: 60,
          spread: 55,
          origin: {
            x: 0,
            y: 0
          },
          colors: ['#FF6B00', '#FFD700', '#FFFFFF']
        });
        confetti({
          particleCount: 4,
          angle: 120,
          spread: 55,
          origin: {
            x: 1,
            y: 0
          },
          colors: ['#FF6B00', '#FFD700', '#FFFFFF']
        });
        if (Date.now() < end) {
          requestAnimationFrame(frame);
        }
      };
      frame();
    }
  }, [searchParams]);
  const scrollToProducts = () => {
    document.getElementById("products")?.scrollIntoView({
      behavior: "smooth"
    });
  };
  return <div className="min-h-screen flex flex-col bg-white">
      {/* Prize Banner */}
      {showPrizeBanner && <div className="bg-gradient-to-r from-orange via-orange-hover to-orange text-white py-2 px-3 relative overflow-hidden animate-fade-in">
          <div className="container mx-auto flex items-center justify-center gap-2 relative">
            <PartyPopper className="w-4 h-4" />
            <p className="text-xs md:text-sm font-medium text-center">
              🎉 Ganhou um <span className="font-bold">Xiaomi GRÁTIS</span>! Receba o prémio agora!
            </p>
            <button onClick={() => setShowPrizeBanner(false)} className="absolute right-2 p-0.5 hover:bg-white/20 rounded-full transition-colors">
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>}

      {/* Navbar */}
      <nav className="bg-white/80 backdrop-blur-md border-b border-border/50 sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2 group cursor-pointer" onClick={() => window.location.href = "/loja" + window.location.search}>
            <img src={xiaomiLogo.url} alt="Logótipo da Xiaomi" className="h-6 w-auto" />
            <span className="text-lg font-semibold text-card-foreground">Kamba Card</span>
          </div>

          {/* Nav Links */}
          <div className="hidden md:flex items-center gap-8">
            <a href="#" className="text-card-foreground font-medium border-b-2 border-orange pb-1 hover:text-orange transition-colors">
              Início
            </a>
            <a href="#products" className="text-muted-foreground hover:text-card-foreground transition-colors relative after:absolute after:bottom-0 after:left-0 after:w-0 after:h-0.5 after:bg-orange hover:after:w-full after:transition-all">
              Produtos
            </a>
            <a href="#" className="text-muted-foreground hover:text-card-foreground transition-colors relative after:absolute after:bottom-0 after:left-0 after:w-0 after:h-0.5 after:bg-orange hover:after:w-full after:transition-all">
              Promoções
            </a>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3">
            <button className="p-2 rounded-full text-muted-foreground hover:text-card-foreground hover:bg-muted/50 transition-all">
              <Search className="w-5 h-5" />
            </button>
            <button className="relative p-2 rounded-full text-muted-foreground hover:text-card-foreground hover:bg-muted/50 transition-all">
              <ShoppingCart className="w-5 h-5" />
              {cartCount > 0 && <span className="absolute -top-1 -right-1 w-5 h-5 bg-orange text-white text-xs rounded-full flex items-center justify-center font-medium animate-scale-in">
                  {cartCount}
                </span>}
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      

      {/* Products Section */}
      <section id="products" className="py-12 bg-gradient-to-b from-white to-muted/30">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.map((product, index) => <ProductCard key={product.id} product={product} onClick={() => window.location.href = `/produto/${product.id}` + window.location.search} index={index} />)}
          </div>
        </div>
      </section>

      {/* Footer */}
      <Footer variant="store" />
    </div>;
};
const ProductCard = ({
  product,
  onClick,
  index
}: {
  product: Product;
  onClick: () => void;
  index: number;
}) => {
  const [isHovered, setIsHovered] = useState(false);
  return <div onClick={onClick} onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)} className="bg-white rounded-2xl border border-border/50 overflow-hidden hover:shadow-xl hover:shadow-orange/10 transition-all duration-300 group cursor-pointer hover:-translate-y-1 animate-fade-in" style={{
    animationDelay: `${index * 0.1}s`
  }}>
      {/* Image Container */}
      <div className="relative bg-gradient-to-br from-muted/30 to-muted/50 p-6 h-52 flex items-center justify-center overflow-hidden">
        {/* Discount Badge */}
        <div className="absolute top-3 left-3 bg-gradient-to-r from-orange to-orange-hover text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-lg shadow-orange/25 z-10">
          -{product.discount}%
        </div>

        {/* Last Units Badge */}
        {product.isLast && <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm border border-orange/20 text-orange text-xs font-semibold px-2.5 py-1.5 rounded-full flex items-center gap-1.5 z-10 animate-pulse">
            <Clock className="w-3 h-3" />
            Últimas!
          </div>}

        {/* Product Image */}
        <img src={product.image} alt={product.name} className={`max-h-full max-w-full object-contain transition-transform duration-500 ${isHovered ? 'scale-110' : 'scale-100'}`} />

        {/* Hover overlay */}
        <div className={`absolute inset-0 bg-gradient-to-t from-orange/10 to-transparent transition-opacity duration-300 ${isHovered ? 'opacity-100' : 'opacity-0'}`} />
      </div>

      {/* Content */}
      <div className="p-5">
        {/* Rating */}
        <div className="flex items-center gap-1 mb-2">
          {[...Array(5)].map((_, i) => <Star key={i} className="w-3.5 h-3.5 fill-orange text-orange" />)}
          <span className="text-muted-foreground text-xs ml-1 font-medium">({product.rating})</span>
        </div>

        {/* Name */}
        <h3 className="text-card-foreground font-semibold text-sm mb-3 line-clamp-2 min-h-[40px] group-hover:text-orange transition-colors">
          {product.name}
        </h3>

        {/* Prices */}
        <div className="mb-3">
          <p className="text-muted-foreground text-xs line-through">
            {formatStorePrice(product.originalPrice)}
          </p>
          <p className="text-orange font-bold text-2xl">
            {formatStorePrice(product.price)}
          </p>
        </div>

        {/* Stock */}
        <div className="flex items-center justify-between mb-3">
          <p className="text-muted-foreground text-xs">
            Restam <span className="text-orange font-bold">{product.stock}</span> unidades
          </p>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden mb-4">
          <div className="h-full bg-gradient-to-r from-orange to-orange-hover rounded-full transition-all duration-1000" style={{
          width: `${Math.min(100, product.stock / 30 * 100)}%`
        }} />
        </div>

        {/* CTA Button */}
        <Button 
          onClick={(e) => {
            e.stopPropagation();
            window.location.href = product.checkoutUrl + window.location.search;
          }}
          className="w-full bg-gradient-to-r from-orange to-orange-hover hover:from-orange-hover hover:to-orange text-white font-semibold py-5 rounded-xl shadow-md shadow-orange/20 hover:shadow-lg hover:shadow-orange/30 transition-all"
        >
          Receber o Prémio
        </Button>
      </div>
    </div>;
};
export default Loja;