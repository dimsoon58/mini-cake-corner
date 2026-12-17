import { ArrowRight, ExternalLink, ShoppingCart } from "lucide-react";
import { Link } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { useLang } from "@/context/LanguageContext";

const AdminClientOrders = () => {
  const { t } = useLang();

  return (
    <AdminLayout>
      <div className="p-4 lg:p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">{t("Client orders", "Commandes clients")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("Place a new order on behalf of a customer", "Passer une nouvelle commande au nom d'un client")}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 flex flex-col gap-4 max-w-lg">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2.5">
              <ShoppingCart className="w-5 h-5 text-primary" strokeWidth={1.75} />
            </div>
            <div>
              <p className="font-semibold">{t("Order form", "Formulaire de commande")}</p>
              <p className="text-sm text-muted-foreground">
                {t("Guided step-by-step configuration", "Configuration guidée étape par étape")}
              </p>
            </div>
          </div>

          <p className="text-sm text-muted-foreground">
            {t(
              "Configure a cake step by step: type, size, flavour, design, colours, candles, date and customer details.",
              "Configurez un gâteau étape par étape : type, taille, goût, design, couleurs, bougies, date et coordonnées du client."
            )}
          </p>

          <div className="flex flex-col sm:flex-row gap-2">
            <Button asChild className="flex-1">
              <Link to="/customize">
                {t("Open order form", "Ouvrir le formulaire")}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <a href="/customize" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-4 h-4 mr-1.5" />
                {t("New tab", "Nouvel onglet")}
              </a>
            </Button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminClientOrders;
