import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localeFromPathname } from "@/lib/locale";
import RootLayout from "@/app/layout";
import SpanishLandingPage from "@/app/es/page";
import LocaleProvider from "@/components/LocaleProvider";
import SiteChrome from "@/components/SiteChrome";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PromoBanner from "@/components/PromoBanner";
import EmailCapture from "@/components/EmailCapture";
import QuickContact from "@/components/QuickContact";
import QuoteWizard from "@/components/QuoteWizard";
import { site } from "@/data/site";

const { mockPathname, mockSubmitQuote } = vi.hoisted(() => ({
  mockPathname: { value: "/" },
  mockSubmitQuote: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname.value,
}));

vi.mock("@/lib/spam", () => ({
  useSpamGuard: () => ({ hp: "", setHp: vi.fn(), isSpam: () => false }),
  HoneypotField: () => null,
}));

vi.mock("@/components/Section", () => ({
  Reveal: ({ children, id }) => <div id={id}>{children}</div>,
  SectionHeader: ({ eyebrow, title }) => (
    <div>
      <span>{eyebrow}</span>
      <h2>{title}</h2>
    </div>
  ),
}));

vi.mock("@/lib/db", () => ({
  db: { submitQuote: mockSubmitQuote },
}));

vi.mock("@/lib/track", () => ({ track: vi.fn() }));

vi.mock("next/font/google", () => ({
  Archivo: () => ({ variable: "font-archivo", className: "font-archivo" }),
  Archivo_Black: () => ({ variable: "font-archivo-black", className: "font-archivo-black" }),
}));

function renderWithLocale(children) {
  return render(<LocaleProvider>{children}</LocaleProvider>);
}

async function completeSpanishQuote() {
  fireEvent.change(screen.getByLabelText("Nombre completo *"), { target: { value: "Jordan Rivera" } });
  fireEvent.change(screen.getByLabelText("Correo electrónico *"), { target: { value: "jordan@example.com" } });
  fireEvent.change(screen.getByLabelText("Teléfono *"), { target: { value: "661-555-0100" } });
  fireEvent.click(screen.getByRole("button", { name: /continuar/i }));

  await screen.findByText("¿Qué vamos a imprimir?");
  fireEvent.click(screen.getByLabelText(/Camisetas Personalizadas/));
  fireEvent.click(screen.getByRole("button", { name: "Negro" }));
  fireEvent.change(screen.getByLabelText("Método de impresión"), { target: { value: "Screen Print" } });
  fireEvent.change(screen.getByLabelText("Notas del proyecto"), { target: { value: "Entrega en Palmdale" } });
}

describe("Spanish localization", () => {
  beforeEach(() => {
    mockPathname.value = "/";
    mockSubmitQuote.mockReset();
    mockSubmitQuote.mockResolvedValue({});
    document.documentElement.lang = "en";
    localStorage.clear();
  });

  it("selects Spanish only for the Spanish route tree", () => {
    expect(localeFromPathname("/es")).toBe("es");
    expect(localeFromPathname("/es/cotizar")).toBe("es");
    expect(localeFromPathname("/")).toBe("en");
    expect(localeFromPathname("/services")).toBe("en");
    expect(localeFromPathname("/espresso")).toBe("en");
  });

  it("server-renders the document language from the route", () => {
    mockPathname.value = "/es";
    const spanishHtml = renderToStaticMarkup(
      <RootLayout><p>Contenido en español</p></RootLayout>,
    );
    expect(spanishHtml).toContain('<html lang="es"');
    expect(spanishHtml).not.toContain('<html lang="en"');

    mockPathname.value = "/services";
    const englishHtml = renderToStaticMarkup(
      <RootLayout><p>English content</p></RootLayout>,
    );
    expect(englishHtml).toContain('<html lang="en"');
  });

  it("sets the document language for Spanish routes", async () => {
    mockPathname.value = "/es/cotizar";
    renderWithLocale(<div>Contenido</div>);

    await waitFor(() => expect(document.documentElement.lang).toBe("es"));
  });

  it("renders the navigation and quote action in Spanish", () => {
    mockPathname.value = "/es";
    renderWithLocale(<Navbar />);

    expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Cotizar" }).every((link) => link.getAttribute("href") === "/es/cotizar")).toBe(true);
    expect(screen.getAllByRole("link", { name: "English" }).every((link) => link.getAttribute("href") === "/")).toBe(true);
    expect(screen.getByRole("button", { name: "Abrir menú" })).toBeInTheDocument();
  });

  it("renders the footer and trust badges in Spanish", () => {
    mockPathname.value = "/es";
    renderWithLocale(<Footer />);

    expect(screen.getByRole("heading", { name: "Servicios" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Camisetas Personalizadas" })).toHaveAttribute(
      "href",
      "/es#servicio-custom-t-shirts",
    );
    expect(screen.getByRole("link", { name: "Montajes para Eventos" })).toBeInTheDocument();
    expect(screen.queryByText(/Gang Sheets/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Displays/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Enlaces Rápidos" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Áreas que Atendemos" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Visítanos / Contacto" })).toBeInTheDocument();
    expect(screen.getByText("Todos los derechos reservados.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Entrega Rápida" })).toBeInTheDocument();
  });

  it("renders the promotion in Spanish and links it to the Spanish quote", () => {
    mockPathname.value = "/es";
    renderWithLocale(<PromoBanner />);

    const promo = screen.getByRole("region", { name: "Promoción Actual" });
    expect(promo).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ofertas para el primer pedido/ })).toHaveAttribute("href", "/es/cotizar");
    expect(screen.getByRole("button", { name: "Descartar promoción" })).toBeInTheDocument();
  });

  it("does not carry a Spanish promotion dismissal into English", async () => {
    mockPathname.value = "/es";
    const { rerender } = renderWithLocale(<PromoBanner />);

    fireEvent.click(screen.getByRole("button", { name: "Descartar promoción" }));
    expect(screen.queryByRole("region", { name: "Promoción Actual" })).not.toBeInTheDocument();

    mockPathname.value = "/";
    rerender(
      <LocaleProvider>
        <PromoBanner />
      </LocaleProvider>,
    );

    expect(await screen.findByRole("region", { name: "Current promotion" })).toBeInTheDocument();
  });

  it("keeps legacy English promotion dismissals", async () => {
    localStorage.setItem(`hh4us_promo_${site.promo.text}`, "1");
    mockPathname.value = "/";

    renderWithLocale(<PromoBanner />);

    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Current promotion" })).not.toBeInTheDocument();
    });
  });

  it("renders the email signup in Spanish", () => {
    mockPathname.value = "/es";
    renderWithLocale(<EmailCapture />);

    expect(screen.getByRole("heading", { name: "Recibe Ofertas de Primer Pedido y Novedades" })).toBeInTheDocument();
    expect(screen.getByLabelText("Correo electrónico")).toHaveAttribute("placeholder", "tu@correo.com");
    expect(screen.getByRole("button", { name: "Avísame" })).toBeInTheDocument();
  });

  it("renders the quick-contact actions in Spanish", () => {
    mockPathname.value = "/es";
    renderWithLocale(<QuickContact />);

    fireEvent.click(screen.getByRole("button", { name: "Abrir menú de contacto rápido" }));

    expect(screen.getByRole("link", { name: "Escríbenos por WhatsApp" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Envíanos un texto" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Llama ahora" })).toBeInTheDocument();
  });

  it("renders the skip link and main content boundary in Spanish", () => {
    mockPathname.value = "/es";
    renderWithLocale(
      <SiteChrome>
        <p>Contenido en español</p>
      </SiteChrome>,
    );

    expect(screen.getByRole("link", { name: "Saltar al contenido" })).toHaveAttribute("href", "#main");
    expect(screen.getByRole("main")).toHaveAttribute("lang", "es");
  });

  it("keeps the shared chrome in English on English routes", () => {
    renderWithLocale(<Navbar />);

    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Get a Quote" }).every((link) => link.getAttribute("href") === "/quote")).toBe(true);
    expect(screen.getByRole("button", { name: "Open menu" })).toBeInTheDocument();
  });

  it("keeps all shared chrome in English on English routes", () => {
    renderWithLocale(
      <SiteChrome>
        <p>English content</p>
      </SiteChrome>,
    );

    expect(screen.getByRole("region", { name: "Current promotion" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Get First-Order Offers and Specials" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveAttribute("placeholder", "you@email.com");
    expect(screen.getByRole("button", { name: "Keep Me Posted" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Quick Links" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open quick contact menu" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Get a Quote" }).every((link) => link.getAttribute("href") === "/quote")).toBe(true);
  });

  it("keeps the existing English quote labels unchanged", () => {
    render(<QuoteWizard />);

    expect(screen.getByText("Contact Info")).toBeInTheDocument();
    expect(screen.getByText("Contact Information")).toBeInTheDocument();
    expect(screen.getByText("Project Details")).toBeInTheDocument();
  });

  it("renders both Spanish quote steps in Spanish", async () => {
    render(<QuoteWizard lang="es" />);

    expect(screen.getByRole("group", { name: "Información de Contacto" })).toBeInTheDocument();
    expect(screen.getByText("Usaremos esta información para dar seguimiento a tu cotización. Sin spam, nunca.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nombre completo *"), { target: { value: "Jordan Rivera" } });
    fireEvent.change(screen.getByLabelText("Correo electrónico *"), { target: { value: "jordan@example.com" } });
    fireEvent.change(screen.getByLabelText("Teléfono *"), { target: { value: "661-555-0100" } });
    fireEvent.click(screen.getByRole("button", { name: /continuar/i }));

    expect(screen.getByText("Detalles del Proyecto")).toBeInTheDocument();
    expect(await screen.findByText("¿Qué vamos a imprimir?")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Camisetas Personalizadas/));

    expect(screen.getByLabelText("Cantidad (playera)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Negro" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Black" })).not.toBeInTheDocument();
    expect(screen.getByText("Hojas DTF")).toBeInTheDocument();
    expect(screen.getByText("Montajes para Eventos")).toBeInTheDocument();
    expect(screen.queryByText(/Gang Sheets/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Displays/)).not.toBeInTheDocument();
    expect(screen.getByText(/Precio por volumen/)).toBeInTheDocument();
    expect(screen.getByText(/24–49 unidades — 15% de descuento/)).toBeInTheDocument();
    expect(screen.getByLabelText("Método de impresión")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Serigrafía" })).toBeInTheDocument();
    expect(screen.getByLabelText("Notas del proyecto")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /atrás/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /enviar solicitud/i })).toBeInTheDocument();
    expect(screen.queryByText("Contact Information")).not.toBeInTheDocument();
    expect(screen.queryByText("What are we printing?")).not.toBeInTheDocument();
  });

  it("renders matching Spanish service anchor targets", () => {
    render(<SpanishLandingPage />);

    expect(document.getElementById("servicios")).toBeInTheDocument();
    expect(document.getElementById("servicio-custom-t-shirts")).toBeInTheDocument();
    expect(document.getElementById("servicio-custom-displays")).toBeInTheDocument();
  });

  it("submits canonical English values from the Spanish wizard", async () => {
    render(<QuoteWizard lang="es" />);
    await completeSpanishQuote();

    fireEvent.click(screen.getByRole("button", { name: /enviar solicitud/i }));

    await waitFor(() => expect(mockSubmitQuote).toHaveBeenCalledTimes(1));
    expect(mockSubmitQuote).toHaveBeenCalledWith(expect.objectContaining({
      product: "Custom T-Shirts",
      colors: ["Black"],
      print_method: "Screen Print",
      lang: "es",
      quantity: 24,
    }));
  });

  it("renders the Spanish success state after submission", async () => {
    render(<QuoteWizard lang="es" />);
    await completeSpanishQuote();

    fireEvent.click(screen.getByRole("button", { name: /enviar solicitud/i }));

    expect(await screen.findByRole("heading", { name: "¡Solicitud Enviada!" })).toBeInTheDocument();
    expect(screen.getByText(/Gracias Jordan/)).toBeInTheDocument();
    expect(screen.getByText(/camisetas personalizadas/)).toBeInTheDocument();
    expect(screen.queryByText("Request Submitted!")).not.toBeInTheDocument();
  });

  it("renders the Spanish submission error state", async () => {
    mockSubmitQuote.mockRejectedValue(new Error("offline"));
    render(<QuoteWizard lang="es" />);
    await completeSpanishQuote();

    fireEvent.click(screen.getByRole("button", { name: /enviar solicitud/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos enviar tu cotización. Tus datos siguen aquí; inténtalo de nuevo o llámanos.",
    );
  });
});
