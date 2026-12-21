/**
 * Conteúdo das páginas legais. Fica fora de `translations.json` porque os
 * documentos têm seções, parágrafos e listas próprias — e precisam ser lidos
 * como texto jurídico, não como microcopy da interface.
 */

export type LegalKind = "privacy" | "terms";
export type LegalLang = "pt" | "en";

export interface LegalSection {
  title: string;
  paragraphs: string[];
  items?: string[];
}

export interface LegalDoc {
  kicker: string;
  title: string;
  updated: string;
  lead: string;
  sections: LegalSection[];
}

const UPDATED_PT = "Última atualização: 17 de dezembro de 2026 · Versão 1.1";
const UPDATED_EN = "Last updated: December 17, 2026 · Version 1.1";

export const LEGAL_DOCS: Record<LegalKind, Record<LegalLang, LegalDoc>> = {
  privacy: {
    pt: {
      kicker: "Legal",
      title: "Privacidade.",
      updated: UPDATED_PT,
      lead:
        "Esta política explica quais dados a HARU coleta, por que coleta, com quem compartilha e como você pode exercer os direitos previstos na Lei Geral de Proteção de Dados (LGPD). Ela vale para o site, para o checkout e para o atendimento.",
      sections: [
        {
          title: "1. Quem somos e como falar conosco",
          paragraphs: [
            "A HARU é uma marca de higiene feita de matéria natural — bambu e crina de cavalo. Para os fins desta política e da Lei nº 13.709/2018 (LGPD), a HARU é a controladora dos dados pessoais tratados neste site.",
            "Canal oficial de privacidade e atendimento: suporte@harunaturais.com.br. Use-o para dúvidas, solicitações de acesso, correção, exclusão ou qualquer outro pedido relacionado aos seus dados. Se a HARU indicar formalmente um encarregado de proteção de dados, o contato será informado nesta página.",
            "A compra é feita sem senha. O acesso à conta é confirmado por um link de uso único enviado ao seu e-mail; com a conta, guardamos seu nome, WhatsApp, endereço e carrinho para agilizar as próximas compras. Coletamos os dados necessários para identificar o pedido, processar o pagamento, entregar os produtos e prestar atendimento.",
          ],
        },
        {
          title: "2. Dados que coletamos",
          paragraphs: [
            "Coletamos apenas o necessário para vender, entregar e atender. As categorias são:",
          ],
          items: [
            "Identificação e contato: nome, e-mail e número de WhatsApp/telefone.",
            "Conta e carrinho: e-mail de acesso, nome, WhatsApp, endereço de entrega e itens do carrinho salvos para a próxima compra. O login é feito por link enviado ao e-mail, sem senha.",
            "Endereço de entrega: CEP, rua, número, complemento, bairro, cidade e UF.",
            "Pedido: produtos, quantidades, valores, frete, cupom, status de pagamento e de envio, referência do pedido e ID de pagamento.",
            "Pagamento: e-mail, nome e, quando você informar no formulário do Mercado Pago, CPF ou CNPJ. A HARU recebe do gateway o status, o ID da transação e os detalhes necessários para conciliar o pedido. Dados completos de cartão e números de conta bancária não são coletados nem armazenados pela HARU; o gateway processa o que for necessário para o meio escolhido.",
            "Navegação: identificador aleatório de sessão, páginas visitadas, produtos vistos, conteúdo do carrinho e, se você preencher o checkout, e-mail e WhatsApp.",
            "Atendimento: conteúdo das mensagens que você envia por e-mail, WhatsApp ou redes sociais, incluindo dados que você decidir informar."
          ],
        },
        {
          title: "3. Dados sensíveis, crianças e newsletter",
          paragraphs: [
            "Não coletamos intencionalmente dados sensíveis, como dados de saúde, biometria, religião ou orientação sexual. Pedimos que você não os envie em campos livres ou mensagens. Se uma compra for feita para uma criança ou adolescente, os dados devem ser os do responsável."
          ],
        },
        {
          title: "4. Para que usamos e com qual base legal",
          paragraphs: ["Cada tratamento tem uma finalidade e uma base legal prevista na LGPD:"],
          items: [
            "Executar o contrato de compra e venda: processar o pedido, cobrar, emitir etiqueta, entregar, trocar, devolver e prestar atendimento (art. 7º, V).",
            "Cumprir obrigações legais e regulatórias: guarda de registros fiscais, contábeis e de defesa do consumidor (art. 7º, II).",
            "Prevenir fraudes e proteger o site: verificar pagamentos, coibir abuso, manter registros de segurança e resolver incidentes (art. 7º, IX, com avaliação de interesse legítimo).",
            "Entender e melhorar a loja: medir visitas, produtos vistos e cestas abandonadas, de forma agregada ou por sessão pseudônima (art. 7º, IX). Você pode se opor a esse tratamento pelo canal de privacidade.",
            "Manter sua conta sem senha, perfil e carrinho: guardar os dados de contato, endereço e itens para preencher o checkout e recuperar a compra em outro navegador ou dispositivo, enquanto a conta estiver ativa (art. 7º, V e IX).",
            "Exercer direitos em processo judicial, administrativo ou arbitral (art. 7º, VI).",
            "Enviar comunicações de marketing somente quando houver consentimento ou outra base legal aplicável (art. 7º, I). As Cartas usam dupla confirmação: o e-mail só entra na lista depois do clique no link de confirmação e pode ser descadastrado a qualquer momento.",
          ],
        },
        {
          title: "5. Com quem compartilhamos",
          paragraphs: [
            "A HARU não vende nem aluga dados pessoais. O compartilhamento é limitado ao necessário para cada serviço:",
          ],
          items: [
            "Mercado Pago: recebe os dados do pagador e do pedido necessários para processar a cobrança (nome, e-mail, CPF/CNPJ quando informado, endereço/CEP, valor, forma de pagamento e identificação da transação). Os dados de cartão são coletados e tokenizados pelo Mercado Pago; a HARU não armazena o número completo do cartão, o código de segurança ou a validade.",
            "Melhor Envio e transportadoras: na cotação, enviamos apenas CEP de origem e destino e dados dos produtos (peso, medidas, valor e quantidade). Para emitir a etiqueta, podem ser enviados nome, CPF, telefone, e-mail e endereço completo do destinatário, além dos dados do remetente. A transportadora recebe o necessário para a entrega.",
            "ViaCEP: recebe apenas o CEP para localizar o endereço. Não enviamos nome, CPF, e-mail ou telefone.",
            "Cloudflare: hospeda o site e o banco de dados D1 e pode processar dados técnicos de acesso e segurança.",
            "Resend: envia os e-mails transacionais da loja e os links de confirmação das Cartas. Recebe o endereço de e-mail do destinatário, o nome e os dados necessários para montar a mensagem (pedido, entrega, link de acesso).",
            "Meta/WhatsApp e Instagram: quando você escolhe falar conosco por esses canais, a conversa é regida também pelas políticas da Meta. A HARU recebe o conteúdo e os dados que você enviar.",
            "Autoridades públicas: quando houver obrigação legal, ordem judicial ou requisição administrativa válida.",
          ],
        },
        {
          title: "6. Transferência internacional",
          paragraphs: [
            "Alguns dos fornecedores acima podem tratar dados fora do Brasil. Quando isso ocorre, a transferência internacional segue o art. 33 da LGPD e as salvaguardas contratuais e de segurança adotadas pelos fornecedores. Você pode pedir mais informações pelo canal de privacidade.",
          ],
        },
        {
          title: "7. Cookies, armazenamento local e sessão",
          paragraphs: [
            "A HARU não usa cookies de publicidade nem pixels de redes sociais. Usamos recursos estritamente necessários para o site funcionar:",
          ],
          items: [
            "haru-cart: guarda o carrinho no seu navegador; com a conta ativa, o carrinho também é salvo no servidor.",
            "haru-lang e haru-theme: guardam o idioma e o tema escolhidos.",
            "haru-session: identificador aleatório de sessão usado para entender visitas e cestas, sem o seu nome.",
            "haru_sessao: cookie de sessão da conta, com HttpOnly, SameSite=Lax e Secure em produção, válido por 30 dias. Guarda apenas um identificador opaco; o token correspondente fica em hash no banco.",
            "haru_admin: cookie de sessão da equipe administrativa, com HttpOnly, SameSite=Lax e Secure em produção, válido por 12 horas.",
          ],
        },
        {
          title: "8. Por quanto tempo guardamos",
          paragraphs: [
            "Guardamos os dados pelo tempo necessário às finalidades acima e aos prazos legais:",
          ],
          items: [
            "Pedidos, pagamentos, notas e registros fiscais: em regra, até 5 anos após a compra, para cumprir obrigações fiscais, contábeis e de defesa do consumidor, ou por prazo maior se houver processo ou determinação legal.",
            "Dados de atendimento: enquanto a conversa for necessária para resolver o pedido ou exercer direitos.",
            "Sessões e eventos de navegação: enquanto forem úteis para entender o uso da loja, prevenir fraudes e corrigir problemas; depois são eliminados ou anonimizados.",
            "Conta, perfil e carrinho: enquanto a conta estiver ativa ou até você pedir a exclusão; sessões expiram em 30 dias.",
            "Lista de cartas: enquanto a inscrição estiver ativa, até você pedir o descadastro ou a exclusão.",
          ],
        },
        {
          title: "9. Seus direitos",
          paragraphs: ["A LGPD garante a você, entre outros direitos:"],
          items: [
            "confirmação de que tratamos seus dados e acesso a eles;",
            "correção de dados incompletos, inexatos ou desatualizados;",
            "anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade;",
            "portabilidade, quando aplicável e observados os segredos comercial e industrial;",
            "eliminação dos dados tratados com base no consentimento, ressalvadas as hipóteses legais de retenção;",
            "informação sobre as entidades com as quais compartilhamos dados;",
            "revogação do consentimento e oposição a tratamentos baseados em legítimo interesse;",
            "revisão de decisões tomadas unicamente por meio automatizado, se existirem;",
            "peticionar à Autoridade Nacional de Proteção de Dados (ANPD).",
          ],
        },
        {
          title: "10. Como exercer seus direitos e pedir a exclusão",
          paragraphs: [
            "Para exercer qualquer direito, escreva para suporte@harunaturais.com.br. Podemos pedir uma confirmação de identidade ou informações do pedido para evitar que terceiros acessem ou apaguem seus dados. Responderemos nos prazos da LGPD; pedidos de confirmação ou acesso serão respondidos em até 15 dias, salvo prazo legal diverso.",
            "Você pode pedir a exclusão dos dados que a HARU mantém sob seu controle, como nome, e-mail, WhatsApp, endereço, itens do pedido e registros de navegação associados a você. Envie o pedido de preferência com o e-mail usado na compra e a referência do pedido.",
            "A HARU elimina ou anonimiza o que está sob seu controle, mas pode manter dados necessários para cumprir obrigações legais ou fiscais, prevenir fraudes, exercer direitos em processo ou atender o Código de Defesa do Consumidor. Nesses casos, informaremos o motivo e o prazo aplicável.",
            "A HARU não controla os bancos de dados de terceiros e, por isso, não consegue apagar diretamente dados que já tenham sido enviados ao Mercado Pago, ao Melhor Envio, às transportadoras ou à Meta. A Cloudflare hospeda o banco D1 da HARU: os dados de pedidos e navegação são eliminados pela HARU no D1, mas registros técnicos e cópias de segurança mantidos pela Cloudflare seguem os prazos do provedor. Quando possível, encaminharemos o pedido ou indicaremos o canal de privacidade de cada fornecedor para que você exerça o direito diretamente.",
            "Dados em cópias de segurança podem permanecer por período limitado até a rotação normal dos backups, após o que são eliminados ou deixam de ser acessíveis.",
          ],
        },
        {
          title: "11. Segurança e incidentes",
          paragraphs: [
            "Adotamos medidas técnicas e administrativas para proteger os dados, como HTTPS, acesso restrito ao painel administrativo, credenciais fora do código-fonte, controle de acesso e minimização dos dados coletados. Nenhum sistema é totalmente imune a incidentes.",
            "Se ocorrer um incidente relevante, a HARU adotará as medidas cabíveis e comunicará os titulares e a ANPD quando exigido pela legislação.",
          ],
        },
        {
          title: "12. Alterações e contato",
          paragraphs: [
            "Podemos atualizar esta política para refletir mudanças na loja, nos serviços ou na lei. A versão vigente ficará nesta página, com a data de atualização. Mudanças relevantes serão comunicadas no site ou pelos canais de contato quando aplicável.",
            "Canal de privacidade: suporte@harunaturais.com.br. Se você não ficar satisfeito com a resposta, pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD), pelo site gov.br/anpd.",
          ],
        },
      ],
    },
    en: {
      kicker: "Legal",
      title: "Privacy.",
      updated: UPDATED_EN,
      lead:
        "This policy explains what data HARU collects, why it is collected, who it is shared with, and how you can exercise your rights under the Brazilian General Data Protection Law (LGPD). It applies to the website, the checkout, and customer service.",
      sections: [
        {
          title: "1. Who we are and how to contact us",
          paragraphs: [
            "HARU is a hygiene brand made from natural matter — bamboo and horsehair. For the purposes of this policy and Law No. 13,709/2018 (LGPD), HARU is the controller of the personal data processed on this website.",
            "Official privacy and customer service channel: suporte@harunaturais.com.br. Use it for questions, access, correction, deletion, or any other request regarding your data. If HARU formally appoints a data protection officer, the contact will be provided on this page.",
            "Purchases are made without a password. Access to your account is confirmed by a single-use link sent to your email; with the account, we keep your name, WhatsApp, address, and basket to speed up future purchases. We collect the data needed to identify the order, process payment, deliver the products, and provide support.",
          ],
        },
        {
          title: "2. Data we collect",
          paragraphs: ["We collect only what is necessary to sell, deliver, and support. The categories are:"],
          items: [
            "Identification and contact: name, email, and WhatsApp/phone number.",
            "Account and basket: sign-in email, name, WhatsApp, delivery address, and basket items saved for your next purchase. Sign-in works through a link sent to your email, with no password.",
            "Delivery address: postal code, street, number, complement, neighborhood, city, and state.",
            "Order: products, quantities, amounts, shipping, coupon, payment and shipping status, order reference, and payment ID.",
            "Payment: email, name, and, when provided in the Mercado Pago form, CPF or CNPJ. HARU receives the status, transaction ID, and details needed to reconcile the order from the gateway. Full card data and bank account numbers are not collected or stored by HARU; the gateway processes what is needed for the chosen method.",
            "Browsing: a random session identifier, pages visited, products viewed, cart contents, and, if you fill in the checkout, email and WhatsApp.",
            "Customer service: the content of messages you send by email, WhatsApp, or social media, including any data you choose to provide."
          ],
        },
        {
          title: "3. Sensitive data, children, and newsletter",
          paragraphs: [
            "We do not intentionally collect sensitive data such as health, biometric, religious, or sexual orientation data. Please do not send it in free-text fields or messages. If a purchase is made for a child or adolescent, the data must belong to the guardian."
          ],
        },
        {
          title: "4. Purposes and legal bases",
          paragraphs: ["Each processing activity has a purpose and a legal basis under the LGPD:"],
          items: [
            "Performing the purchase agreement: processing the order, charging, issuing labels, delivering, exchanging, refunding, and providing support (Art. 7, V).",
            "Complying with legal and regulatory obligations: retaining tax, accounting, and consumer-defense records (Art. 7, II).",
            "Preventing fraud and protecting the site: verifying payments, preventing abuse, keeping security records, and resolving incidents (Art. 7, IX, based on a legitimate interest assessment).",
            "Understanding and improving the store: measuring visits, products viewed, and abandoned carts, in aggregate or through a pseudonymous session (Art. 7, IX). You may object to this processing through the privacy channel.",
            "Maintaining your passwordless account, profile, and basket: keeping contact details, address, and items to prefill checkout and recover your purchase on another browser or device, while the account is active (Art. 7, V and IX).",
            "Exercising rights in judicial, administrative, or arbitration proceedings (Art. 7, VI).",
            "Sending marketing communications only with consent or another applicable legal basis (Art. 7, I). Letters use double opt-in: the email only joins the list after the confirmation link is clicked and can be unsubscribed at any time.",
          ],
        },
        {
          title: "5. Who we share data with",
          paragraphs: ["HARU does not sell or rent personal data. Sharing is limited to what each service needs:"],
          items: [
            "Mercado Pago: receives the payer and order data needed to process the charge (name, email, CPF/CNPJ when provided, address/postal code, amount, payment method, and transaction identification). Card data is collected and tokenized by Mercado Pago; HARU does not store the full card number, security code, or expiration date.",
            "Melhor Envio and carriers: for a quote, we send only the origin and destination postal codes and product data (weight, dimensions, value, and quantity). To issue a label, name, CPF, phone, email, full recipient address, and sender data may be sent. The carrier receives what it needs for delivery.",
            "ViaCEP: receives only the postal code to find the address. We do not send name, CPF, email, or phone.",
            "Cloudflare: hosts the website and the D1 database and may process technical access and security data.",
            "Resend: sends the store’s transactional emails and the Letters confirmation links. It receives the recipient’s email address, name, and the data needed to build the message (order, delivery, access link).",
            "Meta/WhatsApp and Instagram: when you choose to talk to us through these channels, the conversation is also governed by Meta’s policies. HARU receives the content and data you send.",
            "Public authorities: when required by law, court order, or a valid administrative request.",
          ],
        },
        {
          title: "6. International transfers",
          paragraphs: [
            "Some of the providers above may process data outside Brazil. When that happens, the international transfer follows Art. 33 of the LGPD and the contractual and security safeguards adopted by the providers. You may request more information through the privacy channel.",
          ],
        },
        {
          title: "7. Cookies, local storage, and session",
          paragraphs: [
            "HARU does not use advertising cookies or social media pixels. We use only what is necessary for the site to work:",
          ],
          items: [
            "haru-cart: stores the basket in your browser; with an active account, the basket is also saved on the server.",
            "haru-lang and haru-theme: store your language and theme choices.",
            "haru-session: a random session identifier used to understand visits and carts, without your name.",
            "haru_sessao: account session cookie, HttpOnly, SameSite=Lax, Secure in production, valid for 30 days. It stores only an opaque identifier; the matching token is kept hashed in the database.",
            "haru_admin: admin session cookie, HttpOnly, SameSite=Lax, Secure in production, valid for 12 hours.",
          ],
        },
        {
          title: "8. How long we keep data",
          paragraphs: ["We keep data for as long as needed for the purposes above and for legal periods:"],
          items: [
            "Orders, payments, invoices, and tax records: as a rule, up to 5 years after the purchase, to comply with tax, accounting, and consumer-defense obligations, or longer if there is a legal proceeding or legal requirement.",
            "Customer service data: while the conversation is needed to resolve the order or exercise rights.",
            "Sessions and browsing events: while useful to understand store usage, prevent fraud, and fix problems; afterward they are deleted or anonymized.",
            "Account, profile, and basket: while the account is active or until you request deletion; sessions expire after 30 days.",
            "Letters list: while the subscription is active, until you unsubscribe or request deletion.",
          ],
        },
        {
          title: "9. Your rights",
          paragraphs: ["The LGPD gives you, among others, the right to:"],
          items: [
            "confirmation that we process your data and access to it;",
            "correction of incomplete, inaccurate, or outdated data;",
            "anonymization, blocking, or deletion of unnecessary, excessive, or unlawfully processed data;",
            "portability, where applicable and subject to trade and industrial secrets;",
            "deletion of data processed based on consent, except for legal retention cases;",
            "information about the entities with which we share data;",
            "withdraw consent and object to processing based on legitimate interest;",
            "review decisions made solely by automated means, if any;",
            "file a petition with the Brazilian Data Protection Authority (ANPD).",
          ],
        },
        {
          title: "10. How to exercise your rights and request deletion",
          paragraphs: [
            "To exercise any right, write to suporte@harunaturais.com.br. We may ask for identity confirmation or order information to prevent third parties from accessing or deleting your data. We will respond within the periods set by the LGPD; requests for confirmation or access will be answered within 15 days, unless another legal period applies.",
            "You may request deletion of the data HARU keeps under its control, such as name, email, WhatsApp, address, order items, and browsing records associated with you. Please send the request with the email used for the purchase and the order reference when possible.",
            "HARU deletes or anonymizes what is under its control, but may retain data needed to comply with legal or tax obligations, prevent fraud, exercise rights in proceedings, or comply with the Consumer Defense Code. In those cases, we will explain the reason and the applicable period.",
            "HARU does not control third-party databases and therefore cannot directly delete data already sent to Mercado Pago, Melhor Envio, carriers, or Meta. Cloudflare hosts HARU’s D1 database: order and browsing data are deleted by HARU in D1, but technical records and backups kept by Cloudflare follow the provider’s retention periods. When possible, we will forward the request or provide each provider’s privacy channel so you can exercise the right directly.",
            "Data in backups may remain for a limited period until normal backup rotation, after which it is deleted or becomes inaccessible.",
          ],
        },
        {
          title: "11. Security and incidents",
          paragraphs: [
            "We adopt technical and administrative measures to protect data, such as HTTPS, restricted access to the admin panel, credentials kept out of source code, access control, and data minimization. No system is entirely immune to incidents.",
            "If a relevant incident occurs, HARU will take appropriate measures and notify data subjects and the ANPD when required by law.",
          ],
        },
        {
          title: "12. Changes and contact",
          paragraphs: [
            "We may update this policy to reflect changes in the store, the services, or the law. The current version will remain on this page with its update date. Material changes will be communicated on the site or through the contact channels when applicable.",
            "Privacy channel: suporte@harunaturais.com.br. If you are not satisfied with the response, you may complain to the Brazilian Data Protection Authority (ANPD) at gov.br/anpd.",
          ],
        },
      ],
    },
  },
  terms: {
    pt: {
      kicker: "Legal",
      title: "Termos de uso.",
      updated: UPDATED_PT,
      lead:
        "Estes termos valem para o uso do site da HARU, para a compra dos produtos e para o atendimento. Ao navegar ou comprar, você concorda com eles. A Política de Privacidade complementa este documento e explica o tratamento de dados.",
      sections: [
        {
          title: "1. Identificação e contato",
          paragraphs: [
            "A HARU é uma marca de higiene feita de matéria natural, que vende escovas de bambu com cerdas de crina de cavalo e os produtos da coleção exibida no site.",
            "Canal oficial: suporte@harunaturais.com.br. Instagram: @harunaturais. A HARU também pode contatar você pelo WhatsApp informado no pedido.",
            "Estes termos são regidos pela legislação brasileira, em especial pelo Código de Defesa do Consumidor (Lei nº 8.078/1990), pelo Código Civil e pelo Marco Civil da Internet (Lei nº 12.965/2014).",
          ],
        },
        {
          title: "2. Aceitação",
          paragraphs: [
            "Ao acessar o site, você declara ter capacidade para contratar ou estar acompanhado do responsável legal, e concorda com estes termos. Se não concordar, não use a loja nem conclua a compra.",
            "O uso do site também implica ciência da Política de Privacidade.",
          ],
        },
        {
          title: "3. Produtos e informações",
          paragraphs: [
            "As escovas HARU têm cabo de bambu selecionado, sem verniz plástico, e cerdas de crina de cavalo esterilizadas a vapor. Por serem naturais, podem apresentar variações de cor, textura e espessura.",
            "Fotos e textos são ilustrativos e podem ser atualizados. As características essenciais e o preço vigente são os exibidos no momento da compra.",
            "Os produtos são itens de higiene pessoal e não são dispositivos médicos. O conteúdo do site, inclusive o texto sobre microplásticos, é informativo e não substitui avaliação odontológica ou médica.",
            "As cerdas podem se soltar naturalmente, porque não usamos cola sintética; isso não é defeito. Siga as notas de uso e cuidado.",
          ],
        },
        {
          title: "4. Pedido",
          paragraphs: [
            "A compra é feita com acesso por link de uso único enviado ao seu e-mail, sem senha. Para concluir, você confirma o e-mail, informa WhatsApp, nome e endereço completo. O pedido só é considerado recebido após a confirmação do pagamento e a conferência de estoque.",
            "Você é responsável pela exatidão dos dados. Endereço incompleto, e-mail ou telefone incorretos podem impedir a entrega e o contato.",
            "A HARU pode recusar ou cancelar pedidos em caso de erro evidente de preço, indisponibilidade, suspeita de fraude, falha de pagamento ou impossibilidade de entrega. Se o pagamento já tiver sido feito, o valor será devolvido pelo mesmo meio, conforme o caso.",
            "Se você identificar erro no pedido, escreva para suporte@harunaturais.com.br o quanto antes.",
          ],
        },
        {
          title: "5. Preços, pagamento e cupons",
          paragraphs: [
            "Os preços são em reais (BRL) e incluem apenas o produto, salvo indicação expressa. O frete é calculado à parte.",
            "O pagamento é processado pelo Mercado Pago, com os meios disponibilizados no checkout (PIX, cartão, boleto ou transferência, conforme a oferta). A HARU não coleta nem armazena número de conta bancária, o número completo do cartão, o código de segurança ou a validade; esses dados são tratados pelo gateway.",
            "A aprovação depende do Mercado Pago e da emissora do cartão. Pedido recusado não é concluído; pedido pendente pode ser acompanhado pelos canais de atendimento.",
            "Cupons são pessoais, temporários, não cumulativos, não reembolsáveis e podem ser cancelados em caso de uso indevido. Cupom de teste não vale em compra real.",
            "O valor cobrado é o calculado pelo servidor da HARU no momento da compra. Divergências de preço no navegador não prevalecem.",
          ],
        },
        {
          title: "6. Frete e entrega",
          paragraphs: [
            "O frete é cotado pelo Melhor Envio e pelas transportadoras disponíveis. Quando a integração não está configurada, o site mostra uma estimativa por região; nesse caso, o valor e o prazo são aproximados e identificados como estimativa no checkout.",
            "O prazo começa a contar após a confirmação do pagamento e a emissão da etiqueta. Ele pode variar por região, feriados, greves, condições climáticas ou indisponibilidade da transportadora.",
            "A entrega é feita no endereço informado. Certifique-se de que há alguém para receber. Se a transportadora não conseguir entregar por dados incorretos ou ausência, o pedido pode retornar e um novo frete pode ser cobrado.",
            "Confira o produto no recebimento. Danos aparentes devem ser informados imediatamente, com foto, para suporte@harunaturais.com.br.",
          ],
        },
        {
          title: "7. Trocas, devoluções e direito de arrependimento",
          paragraphs: [
            "Você pode exercer o direito de arrependimento em até 7 dias corridos a partir do recebimento, conforme o art. 49 do CDC, desde que o produto esteja em condições de devolução. Por ser item de higiene, pedimos que a embalagem não tenha sido violada; se tiver sido, avaliaremos o caso sem afastar os direitos legais.",
            "Produto com defeito ou diferente do pedido: entre em contato em até 30 dias do recebimento, com fotos e o número do pedido. A HARU fará a troca, o reparo ou o reembolso conforme a lei.",
            "Para devoluções, siga as instruções do atendimento. O reembolso será feito pelo mesmo meio de pagamento, após a conferência do produto, em prazo compatível com o gateway e a emissora do cartão.",
            "Desgaste natural, variação de cor do bambu, cerdas que se soltam com o uso e danos por uso inadequado não são defeitos.",
          ],
        },
        {
          title: "8. Uso e cuidados",
          paragraphs: [
            "Use a escova conforme as notas de uso: enxágue, sacuda, seque em pé com as cerdas para cima e não deixe de molho. Troque quando as cerdas perderem a eficiência.",
            "Crianças devem usar sob supervisão de um adulto. Interrompa o uso se houver irritação, sangramento persistente ou reação alérgica e procure orientação profissional.",
            "O bambu e a crina são materiais naturais; o descarte pode ir para compostagem, conforme as orientações do site e a realidade da sua região.",
          ],
        },
        {
          title: "9. Propriedade intelectual",
          paragraphs: [
            "Textos, fotos, ilustrações, marca, identidade visual e código do site pertencem à HARU ou são usados com autorização. Você pode navegar e comprar, mas não pode copiar, reproduzir, vender, raspar (scraping) ou explorar comercialmente o conteúdo sem autorização escrita.",
            "O nome HARU, o símbolo e os elementos visuais não podem ser usados de forma que sugira parceria ou endosso sem consentimento.",
          ],
        },
        {
          title: "10. Condutas proibidas",
          paragraphs: [
            "É proibido: fornecer dados falsos; fraudar pagamentos; tentar acessar áreas restritas; interferir no funcionamento do site; usar robôs ou scraping para extrair dados; enviar conteúdo ilícito; e usar a loja para fins ilegais.",
            "A HARU pode bloquear pedidos, cancelar compras e adotar medidas legais em caso de violação.",
          ],
        },
        {
          title: "11. Serviços de terceiros e links",
          paragraphs: [
            "O site usa serviços de terceiros, como Mercado Pago (pagamento), Melhor Envio e transportadoras (frete e entrega), ViaCEP (CEP) e Cloudflare (hospedagem). Esses serviços têm termos e políticas próprios, pelos quais não somos responsáveis.",
            "Links para Instagram, WhatsApp ou outros sites levam a ambientes de terceiros. A HARU não controla esses ambientes.",
          ],
        },
        {
          title: "12. Limitação de responsabilidade",
          paragraphs: [
            "A HARU responde pelas obrigações previstas na legislação consumerista e por danos decorrentes de falha comprovada na prestação do serviço. Nada nestes termos afasta direitos irrenunciáveis do consumidor.",
            "Não respondemos por caso fortuito, força maior, uso inadequado do produto, informações incorretas fornecidas pelo cliente ou falhas de serviços de terceiros que fujam ao nosso controle razoável.",
          ],
        },
        {
          title: "13. Privacidade",
          paragraphs: [
            "O tratamento de dados pessoais é explicado na Política de Privacidade, parte integrante destes termos. Ela descreve os dados coletados, as finalidades, o compartilhamento com Mercado Pago, Melhor Envio, transportadoras, ViaCEP, Cloudflare e Meta, os prazos de retenção e como pedir acesso, correção ou exclusão.",
            "Para pedidos de privacidade e exclusão: suporte@harunaturais.com.br.",
          ],
        },
        {
          title: "14. Alterações, lei e foro",
          paragraphs: [
            "A HARU pode atualizar estes termos para refletir mudanças no site, nos produtos ou na lei. A versão vigente fica nesta página, com a data de atualização. Mudanças relevantes serão comunicadas no site.",
            "Aplica-se a lei brasileira. Fica eleito o foro do domicílio do consumidor para dirimir controvérsias, quando aplicável a legislação consumerista.",
            "Dúvidas: suporte@harunaturais.com.br.",
          ],
        },
      ],
    },
    en: {
      kicker: "Legal",
      title: "Terms of use.",
      updated: UPDATED_EN,
      lead:
        "These terms apply to your use of the HARU website, the purchase of products, and customer service. By browsing or buying, you agree to them. The Privacy Policy complements this document and explains how data is handled.",
      sections: [
        {
          title: "1. Identification and contact",
          paragraphs: [
            "HARU is a hygiene brand made from natural matter, selling bamboo brushes with horsehair bristles and the products in the collection shown on the website.",
            "Official channel: suporte@harunaturais.com.br. Instagram: @harunaturais. HARU may also contact you through the WhatsApp number provided in the order.",
            "These terms are governed by Brazilian law, especially the Consumer Defense Code (Law No. 8,078/1990), the Civil Code, and the Internet Civil Framework (Law No. 12,965/2014).",
          ],
        },
        {
          title: "2. Acceptance",
          paragraphs: [
            "By accessing the website, you represent that you have legal capacity to contract or are accompanied by a legal guardian, and you agree to these terms. If you do not agree, do not use the store or complete a purchase.",
            "Using the website also means you are aware of the Privacy Policy.",
          ],
        },
        {
          title: "3. Products and information",
          paragraphs: [
            "HARU brushes have a selected bamboo handle with no plastic varnish and steam-sterilized horsehair bristles. Because they are natural, they may vary in color, texture, and thickness.",
            "Photos and text are illustrative and may be updated. The essential characteristics and current price are those shown at the time of purchase.",
            "The products are personal hygiene items, not medical devices. The website content, including the text about microplastics, is informational and does not replace dental or medical advice.",
            "Bristles may loosen naturally because we do not use synthetic glue; this is not a defect. Follow the use and care notes.",
          ],
        },
        {
          title: "4. Orders",
          paragraphs: [
            "Purchases use access via a single-use link sent to your email, with no password. To complete an order, you confirm your email and provide WhatsApp, name, and full address. The order is considered received only after payment confirmation and stock verification.",
            "You are responsible for the accuracy of the data. An incomplete address or incorrect email or phone number may prevent delivery and contact.",
            "HARU may refuse or cancel orders in case of an obvious pricing error, unavailability, suspected fraud, payment failure, or impossibility of delivery. If payment has already been made, the amount will be refunded through the same method, as applicable.",
            "If you identify an error in the order, write to suporte@harunaturais.com.br as soon as possible.",
          ],
        },
        {
          title: "5. Prices, payment, and coupons",
          paragraphs: [
            "Prices are in Brazilian reais (BRL) and include only the product, unless expressly stated otherwise. Shipping is calculated separately.",
            "Payment is processed by Mercado Pago using the methods available at checkout (PIX, card, boleto, or bank transfer, as offered). HARU does not collect or store bank account numbers, the full card number, security code, or expiration date; that data is handled by the gateway.",
            "Approval depends on Mercado Pago and the card issuer. A declined order is not completed; a pending order can be followed through the customer service channels.",
            "Coupons are personal, temporary, non-cumulative, non-refundable, and may be canceled in case of misuse. Test coupons are not valid for real purchases.",
            "The amount charged is the one calculated by HARU’s server at the time of purchase. Price discrepancies in the browser do not prevail.",
          ],
        },
        {
          title: "6. Shipping and delivery",
          paragraphs: [
            "Shipping is quoted through Melhor Envio and the available carriers. When the integration is not configured, the site shows an estimate by region; in that case, the amount and timeframe are approximate and identified as an estimate at checkout.",
            "The delivery period starts after payment confirmation and label issuance. It may vary by region, holidays, strikes, weather conditions, or carrier unavailability.",
            "Delivery is made to the address provided. Make sure someone is available to receive it. If the carrier cannot deliver due to incorrect data or absence, the order may be returned and new shipping may be charged.",
            "Inspect the product upon receipt. Apparent damage must be reported immediately, with a photo, to suporte@harunaturais.com.br.",
          ],
        },
        {
          title: "7. Exchanges, returns, and right of withdrawal",
          paragraphs: [
            "You may exercise the right of withdrawal within 7 calendar days from receipt, under Art. 49 of the Consumer Defense Code, provided the product is in returnable condition. Because this is a hygiene item, we ask that the packaging not be opened; if it has been opened, we will assess the case without limiting your legal rights.",
            "Defective product or product different from the order: contact us within 30 days of receipt, with photos and the order number. HARU will exchange, repair, or refund according to law.",
            "For returns, follow the customer service instructions. The refund will be made through the same payment method, after inspection of the product, within a period compatible with the gateway and card issuer.",
            "Natural wear, bamboo color variation, bristles loosening with use, and damage from improper use are not defects.",
          ],
        },
        {
          title: "8. Use and care",
          paragraphs: [
            "Use the brush according to the use notes: rinse, shake, dry upright with bristles up, and do not soak it. Replace it when the bristles lose effectiveness.",
            "Children should use it under adult supervision. Stop using it if irritation, persistent bleeding, or an allergic reaction occurs and seek professional guidance.",
            "Bamboo and horsehair are natural materials; disposal may go to composting according to the website guidance and your local conditions.",
          ],
        },
        {
          title: "9. Intellectual property",
          paragraphs: [
            "Texts, photos, illustrations, the brand, visual identity, and website code belong to HARU or are used with authorization. You may browse and buy, but you may not copy, reproduce, sell, scrape, or commercially exploit the content without written authorization.",
            "The HARU name, symbol, and visual elements may not be used in a way that suggests partnership or endorsement without consent.",
          ],
        },
        {
          title: "10. Prohibited conduct",
          paragraphs: [
            "It is prohibited to: provide false data; commit payment fraud; attempt to access restricted areas; interfere with the website; use robots or scraping to extract data; send unlawful content; or use the store for illegal purposes.",
            "HARU may block orders, cancel purchases, and take legal measures in case of violation.",
          ],
        },
        {
          title: "11. Third-party services and links",
          paragraphs: [
            "The website uses third-party services such as Mercado Pago (payment), Melhor Envio and carriers (shipping and delivery), ViaCEP (postal code), and Cloudflare (hosting). These services have their own terms and policies, for which we are not responsible.",
            "Links to Instagram, WhatsApp, or other sites lead to third-party environments. HARU does not control those environments.",
          ],
        },
        {
          title: "12. Limitation of liability",
          paragraphs: [
            "HARU is liable for its obligations under consumer law and for damages arising from proven failure in the service. Nothing in these terms limits non-waivable consumer rights.",
            "We are not liable for fortuitous events, force majeure, improper use of the product, incorrect information provided by the customer, or failures of third-party services beyond our reasonable control.",
          ],
        },
        {
          title: "13. Privacy",
          paragraphs: [
            "The processing of personal data is explained in the Privacy Policy, which is part of these terms. It describes the data collected, the purposes, sharing with Mercado Pago, Melhor Envio, carriers, ViaCEP, Cloudflare, and Meta, retention periods, and how to request access, correction, or deletion.",
            "For privacy and deletion requests: suporte@harunaturais.com.br.",
          ],
        },
        {
          title: "14. Changes, law, and venue",
          paragraphs: [
            "HARU may update these terms to reflect changes in the website, products, or law. The current version remains on this page with its update date. Material changes will be communicated on the site.",
            "Brazilian law applies. The consumer’s domicile venue is elected to resolve disputes, where consumer legislation applies.",
            "Questions: suporte@harunaturais.com.br.",
          ],
        },
      ],
    },
  },
};
