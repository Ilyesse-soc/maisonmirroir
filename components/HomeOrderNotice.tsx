"use client";

import { useCart } from "@/components/CartProvider";

export default function HomeOrderNotice() {
  const { checkoutEnabled, shippingConfigurationLoaded, shippingConfigurationError } = useCart();
  return (
    <div className="home-order-notice" role="status" aria-live="polite">
      <p className="storefront-eyebrow">Votre commande</p>
      <p className="home-order-status">
        {!shippingConfigurationLoaded ? "La collection vous attend" : checkoutEnabled ? "Les commandes sont ouvertes" : "Paiement momentanément indisponible"}
      </p>
      <p>
        {!shippingConfigurationLoaded ? "Découvrez les modèles et préparez votre panier." : checkoutEnabled ? "Choisissez votre tote bag et retrouvez les options de livraison avant le paiement." : shippingConfigurationError ? "La disponibilité du paiement ne peut pas être vérifiée. Veuillez réessayer." : "Vous pouvez découvrir la collection. Veuillez réessayer plus tard pour le paiement."}
      </p>
    </div>
  );
}
