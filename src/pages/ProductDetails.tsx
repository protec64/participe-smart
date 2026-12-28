import xiaomiLogo from "@/assets/xiaomi-logo.svg.asset.json";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { ArrowLeft, Star, ShoppingCart, Truck, Shield, Clock, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import Footer from "@/components/Footer";
import { getProductById } from "@/data/products";

const ProductDetails = () => {
  const { id } = useParams();
  const [selectedImage, setSelectedImage] = useState(0);
  
  const product = getProductById(Number(id));

  if (!product) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white">
        <p className="text-muted-foreground text-lg mb-4">Produto não encontrado</p>
        <Button onClick={() => window.location.href = "/loja" + window.location.search} variant="outline">
          Voltar para a Loja
        </Button>
      </div>
    );
  }

  const formatPrice = (value: number) => {
    return value.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* Navbar */}
      <nav className="bg-white border-b border-border/50 sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <a href="#" onClick={(e) => { e.preventDefault(); window.location.href = "/loja" + window.location.search; }} className="flex items-center gap-2">
            <img 
              src={xiaomiLogo.url}
              alt="Logótipo da Xiaomi"
              className="h-6 w-auto" 
            />
            <span className="text-lg font-semibold text-card-foreground">Kamba Card</span>
          </a>

          <button
            onClick={() => window.location.href = "/loja" + window.location.search}
            className="flex items-center gap-2 text-muted-foreground hover:text-card-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Voltar</span>
          </button>
        </div>
      </nav>

      {/* Product Content */}
      <main className="flex-1 py-8">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
            {/* Image Gallery */}
            <div className="space-y-4">
              {/* Main Image */}
              <div className="relative bg-muted/30 rounded-2xl p-8 aspect-square flex items-center justify-center">
                {/* Discount Badge */}
                <div className="absolute top-4 left-4 bg-orange text-white text-sm font-bold px-3 py-1.5 rounded-lg">
                  -{product.discount}%
                </div>

                {product.isLast && (
                  <div className="absolute top-4 right-4 bg-white border border-border/50 text-muted-foreground text-sm font-medium px-3 py-1.5 rounded-full flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    Últimas unidades!
                  </div>
                )}

                <img
                  src={product.images[selectedImage]}
                  alt={product.name}
                  className="max-h-full max-w-full object-contain"
                />
              </div>

              {/* Thumbnails */}
              <div className="flex gap-3 justify-center">
                {product.images.map((img, index) => (
                  <button
                    key={index}
                    onClick={() => setSelectedImage(index)}
                    className={`w-20 h-20 rounded-xl border-2 p-2 transition-all ${
                      selectedImage === index
                        ? "border-orange bg-orange/5"
                        : "border-border/50 hover:border-orange/50"
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} - ${index + 1}`}
                      className="w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Product Info */}
            <div className="space-y-6">
              {/* Rating */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className="w-5 h-5 fill-orange text-orange"
                    />
                  ))}
                </div>
                <span className="text-muted-foreground text-sm">
                  ({product.rating}) • {product.stock} em stock
                </span>
              </div>

              {/* Name */}
              <h1 className="text-2xl md:text-3xl font-bold text-card-foreground leading-tight">
                {product.name}
              </h1>

              {/* Prices */}
              <div className="space-y-1">
                <p className="text-muted-foreground text-lg line-through">
                  De: {formatPrice(product.originalPrice)}
                </p>
                <div className="flex items-baseline gap-3">
                  <p className="text-orange font-bold text-4xl">
                    {formatPrice(product.price)}
                  </p>
                  <span className="bg-orange/10 text-orange text-sm font-semibold px-2 py-1 rounded">
                    Poupe {formatPrice(product.originalPrice - product.price)}
                  </span>
                </div>
                <p className="text-muted-foreground text-sm">
                  Taxa de recepção do prémio com {product.discount}% de desconto
                </p>
              </div>

              {/* Stock Progress */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Stock disponível</span>
                  <span className="text-orange font-semibold">{product.stock} unidades</span>
                </div>
                <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-orange rounded-full transition-all"
                    style={{ width: `${Math.min(100, (product.stock / 30) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Buy Button */}
              <Button
                onClick={() => window.location.href = product.checkoutUrl + window.location.search}
                className="w-full bg-orange hover:bg-orange-hover text-white font-semibold py-6 text-lg rounded-xl flex items-center justify-center gap-2"
              >
                <ShoppingCart className="w-5 h-5" />
                Comprar Agora
              </Button>

              {/* Benefits */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
                <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl">
                  <Truck className="w-5 h-5 text-orange flex-shrink-0" />
                  <div>
                    <p className="text-card-foreground text-sm font-medium">Entrega Gratuita</p>
                    <p className="text-muted-foreground text-xs">Para Moçambique</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl">
                  <Shield className="w-5 h-5 text-orange flex-shrink-0" />
                  <div>
                    <p className="text-card-foreground text-sm font-medium">Garantia</p>
                    <p className="text-muted-foreground text-xs">12 meses</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl">
                  <Check className="w-5 h-5 text-orange flex-shrink-0" />
                  <div>
                    <p className="text-card-foreground text-sm font-medium">Original</p>
                    <p className="text-muted-foreground text-xs">100% autêntico</p>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="pt-6 border-t border-border/50 space-y-4">
                <h2 className="text-xl font-bold text-card-foreground">Descrição</h2>
                <p className="text-muted-foreground leading-relaxed">
                  {product.description}
                </p>
              </div>

              {/* Specs */}
              <div className="space-y-4">
                <h2 className="text-xl font-bold text-card-foreground">Especificações</h2>
                <div className="bg-muted/30 rounded-xl overflow-hidden">
                  {product.specs.map((spec, index) => (
                    <div
                      key={index}
                      className={`flex justify-between p-4 ${
                        index !== product.specs.length - 1 ? "border-b border-border/50" : ""
                      }`}
                    >
                      <span className="text-muted-foreground">{spec.label}</span>
                      <span className="text-card-foreground font-medium">{spec.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer variant="store" />
    </div>
  );
};

export default ProductDetails;
