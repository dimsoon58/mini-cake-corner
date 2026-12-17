import AdminLayout from "@/components/admin/AdminLayout";
import { useLang } from "@/context/LanguageContext";

// « Menu pour client » : le parcours de commande guidé (10 étapes), affiché
// tel quel dans l'admin. Le contenu vit dans public/menu-client.html.
const AdminClientOrders = () => {
  const { t } = useLang();

  return (
    <AdminLayout>
      <div className="p-2 lg:p-4">
        <iframe
          title={t("Client menu", "Menu pour client")}
          src={`${import.meta.env.BASE_URL}menu-client.html`}
          className="w-full h-[calc(100vh-9rem)] min-h-[560px] rounded-md border border-border bg-background"
        />
      </div>
    </AdminLayout>
  );
};

export default AdminClientOrders;
