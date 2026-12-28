import Header from "@/components/Header";
import Footer from "@/components/Footer";

const Privacy = () => {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-2xl mx-auto">
          <div className="bg-card text-card-foreground rounded-xl shadow-xl px-8 py-10">
            <h1 className="text-2xl font-bold mb-6">Política de Privacidade</h1>
            
            <div className="space-y-4 text-muted-foreground">
              <p>
                Esta Política de Privacidade descreve como as suas informações pessoais são recolhidas,
                usadas e partilhadas quando utiliza o nosso serviço de inquérito.
              </p>
              
              <h2 className="text-lg font-semibold text-card-foreground mt-6">
                Informações Recolhidas
              </h2>
              <p>
                Recolhemos informações que nos fornece directamente ao participar nos nossos inquéritos,
                incluindo as suas respostas e preferências.
              </p>
              
              <h2 className="text-lg font-semibold text-card-foreground mt-6">
                Utilização das Informações
              </h2>
              <p>
                Utilizamos as informações recolhidas para melhorar os nossos produtos e serviços,
                personalizar a sua experiência e enviar comunicações relevantes.
              </p>
              
              <h2 className="text-lg font-semibold text-card-foreground mt-6">
                Partilha de Dados
              </h2>
              <p>
                Não vendemos ou partilhamos as suas informações pessoais com terceiros,
                excepto quando necessário para cumprir obrigações legais, tratar a encomenda ou medir publicidade com a sua autorização, conforme descrito abaixo.
              </p>
              
              <h2 className="text-lg font-semibold text-card-foreground mt-6">Encomendas e pagamento</h2>
              <p>Guardamos nome, telemóvel, e-mail opcional, morada, produtos, valores e histórico para tratar a sua encomenda. Apenas a equipa autorizada pode consultar estes dados. O pedido fica guardado mesmo que feche a página. O pagamento é feito por transferência para uma carteira móvel (M-Pesa, e-Mola ou mKesh). O comprovativo que enviar fica guardado em armazenamento privado, ligado à sua encomenda, e só a equipa autorizada o pode consultar para confirmar o pagamento. Nunca pedimos o PIN nem códigos de segurança da sua carteira.</p>
              <h2 className="text-lg font-semibold text-card-foreground mt-6">Estatísticas e publicidade</h2>
              <p>Usamos também a UTMify para saber que anúncio originou cada visita e encomenda. No navegador, recebe as páginas visitadas, os cliques, os parâmetros da campanha, o endereço IP e dados do navegador, segundo as mesmas regras de autorização descritas abaixo, e pode comunicar esses eventos às plataformas de anúncios. Do nosso servidor, recebe os dados da encomenda, incluindo o contacto do cliente, para registar a venda.</p>
              <p>Com autorização independente, registamos visitas e início de checkout para as nossas estatísticas. Para medir e optimizar os nossos anúncios, usamos o Meta Pixel no navegador e a API de Conversões no servidor, que enviam à Meta (Facebook e Instagram) os seguintes eventos: visita a páginas, visualização de conteúdo, abertura do checkout, encomenda registada, clique no WhatsApp e pagamento confirmado manualmente, com valores em MZN, produto e quantidade. Enviam também o endereço da página sem parâmetros, navegador, endereço IP, cookies da Meta e identificadores de campanha (por exemplo, o clique no anúncio e parâmetros UTM), que guardamos no seu dispositivo e junto da encomenda. Esta medição está activa por omissão fora das regiões cuja lei exige consentimento prévio; nessas regiões só funciona se aceitar. Telemóvel, e-mail opcional, nome, cidade e província só são enviados, transformados por SHA-256, quando existe uma aceitação explícita de publicidade guardada no dispositivo. Nunca enviamos a morada completa, comprovativos nem dados de pagamento. Estes dados servem para medir e optimizar anúncios. Guardamos a referência e a data da autorização. O envio pelo servidor apenas recupera eventos permitidos que o navegador não entregou; nunca contorna uma recusa nem o sinal de privacidade do navegador. A recusa não impede a encomenda.</p>
              <h2 className="text-lg font-semibold text-card-foreground mt-6">
                Os Seus Direitos
              </h2>
              <p>
                Tem o direito de aceder, corrigir ou eliminar as suas informações pessoais
                a qualquer momento. Entre em contacto connosco para exercer esses direitos.
              </p>
            </div>
          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
};

export default Privacy;
