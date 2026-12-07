/**
 * Documentos que acepta quien se registra en Magenta o la activa en su cuenta
 * CycloNet: Términos y Condiciones de Uso de Magenta y la Autorización para el
 * Tratamiento de Datos Personales de CycloNet S.A.S.
 *
 * La VERSIÓN se envía a Authoriza y queda guardada con la aceptación
 * (user_consents). Si cambia el texto, cambia la versión.
 *
 * - Términos de Magenta: BORRADOR del frontend v1, pendiente de revisión legal.
 * - Autorización de datos: copia exacta de la versión cyclonet-datos-2026-09-25
 *   (Shotra/Frontend-Shotra/src/legal/shotra-legal.ts y
 *   Main_Landing/legal/tratamiento-datos.html). No la edite aquí: si cambia,
 *   cambia en todas las apps con una versión nueva.
 */

export const LEGAL_VERSIONS = {
  terms: 'magenta-terminos-2026-12-07',
  habeasData: 'cyclonet-datos-2026-09-25',
} as const;

export type LegalDocKey = 'terminos' | 'datos';

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  items?: string[];
}

export interface LegalDocument {
  title: string;
  version: string;
  intro: string;
  sections: LegalSection[];
}

const CONTACT_EMAIL = 'ti.cyclonet@hotmail.com';

export const MAGENTA_TERMS: LegalDocument = {
  title: 'Términos y Condiciones de Uso de Magenta',
  version: LEGAL_VERSIONS.terms,
  intro:
    'Magenta (Maintenance General Tasks) es una herramienta de CycloNet S.A.S. para que técnicos de mantenimiento ' +
    'organicen sus órdenes de trabajo, clientes y equipos. Al crear su cuenta o activar Magenta, usted acepta estos términos.',
  sections: [
    {
      heading: '1. Qué hace Magenta',
      items: [
        'Le permite registrar a sus clientes y sus equipos, programar y cerrar órdenes de trabajo, llevar los costos de cada trabajo y consultar sus ingresos.',
        'CycloNet S.A.S. no presta los servicios de mantenimiento que usted registra, no es su empleador ni es parte de los acuerdos entre usted y sus clientes.',
      ],
    },
    {
      heading: '2. Su cuenta',
      items: [
        'Debe ser mayor de 18 años y registrar información veraz, completa y actualizada.',
        'La cuenta se activa al confirmar su correo electrónico. Es personal e intransferible y usted debe mantener su contraseña en reserva.',
        'Su cuenta es la misma para todo el ecosistema CycloNet (Authoriza).',
      ],
    },
    {
      heading: '3. Su información y la de sus clientes',
      items: [
        'Usted es responsable de la información que registra en Magenta, incluida la de sus clientes, y de contar con la autorización de ellos para tratar sus datos de contacto.',
        'Los valores que declara como cobrados en cada orden de trabajo deben ser veraces: sobre ellos se calcula la comisión de Magenta.',
      ],
    },
    {
      heading: '4. Comisión por uso de la herramienta',
      items: [
        'Magenta no tiene planes: todos los técnicos usan la aplicación completa.',
        'Por cada orden de trabajo terminada con un valor cobrado, usted reconoce a CycloNet S.A.S. una comisión sobre ese valor, según el esquema vigente del mes en que cierra la orden, que puede consultar en la aplicación. Los cambios del esquema no son retroactivos.',
        'Al activar Magenta, usted recibe un contrato de uso. Las facturas de comisión se emiten sobre ese contrato.',
        'Las comisiones se acumulan y se facturan en el corte mensual (unos días antes del día 1) cuando el acumulado alcanza el mínimo vigente; si no lo alcanza, sigue acumulando para el mes siguiente. La factura se paga por FactoNet.',
        'Si una factura no se paga oportunamente, se pueden generar intereses de mora según la ley. A los 15 días del día de pago se suspende el contrato de uso y a los 20 se cancela, y con él el acceso a Magenta. Usted conserva el acceso a FactoNet para pagar.',
        'Si el trabajo le llegó por SHOTRA, la comisión de intermediación de SHOTRA se cobra aparte, según los términos de SHOTRA.',
      ],
    },
    {
      heading: '5. Conductas no permitidas',
      items: [
        'Declarar valores falsos para reducir la comisión.',
        'Registrar información de terceros sin su autorización o usar Magenta para fines ilegales.',
        'Intentar acceder a información de otros usuarios o afectar el funcionamiento de la plataforma.',
      ],
    },
    {
      heading: '6. Disponibilidad y responsabilidad',
      items: [
        'CycloNet S.A.S. procura que Magenta esté disponible y que su información se conserve con medidas de seguridad razonables, pero no responde por la ejecución, calidad o cobro de los trabajos que usted realiza.',
        'CycloNet S.A.S. puede suspender o cancelar cuentas que incumplan estos términos o la ley.',
      ],
    },
    {
      heading: '7. Cambios, contacto y ley aplicable',
      paragraphs: [
        'Podemos actualizar estos términos; le avisaremos en la aplicación y cada aceptación queda registrada con su versión. ' +
        `Contacto: ${CONTACT_EMAIL}. Estos términos se rigen por las leyes de la República de Colombia.`,
      ],
    },
  ],
};

export const CYCLONET_HABEAS_DATA: LegalDocument = {
  title: 'Autorización para el Tratamiento de Datos Personales',
  version: LEGAL_VERSIONS.habeasData,
  intro:
    'En cumplimiento de la Ley Estatutaria 1581 de 2012 y sus decretos reglamentarios, al marcar la casilla de autorización ' +
    'otorgas tu consentimiento previo, expreso e informado para que CycloNet S.A.S. trate tus datos personales en los términos de este documento.',
  sections: [
    {
      heading: '1. Responsable',
      paragraphs: [
        `CycloNet S.A.S., operador del ecosistema CycloNet (Authoriza, InOut, FactoNet, SHOTRA y Kiri Finance). Contacto para asuntos de datos personales: ${CONTACT_EMAIL}.`,
      ],
    },
    {
      heading: '2. Datos que tratamos',
      items: [
        'Identificación: nombres, apellidos, tipo y número de documento, fecha de nacimiento, sexo y estado civil; para empresas, razón social, NIT y datos de contacto.',
        'Contacto: correo electrónico, teléfono y dirección.',
        'Cuenta y seguridad: credenciales (la contraseña se guarda cifrada), roles, registros de acceso, dirección IP y navegador.',
        'Contratación y facturación: planes, contratos, facturas, pagos y estado de cartera.',
        'Según la aplicación que uses: en SHOTRA, tu ubicación cuando la compartes, tu perfil, portafolio, propuestas, mensajes, calificaciones y declaraciones de pago; en InOut, la información de inventario, ventas y clientes que registres.',
        'No solicitamos datos sensibles ni datos de niñas, niños o adolescentes.',
      ],
    },
    {
      heading: '3. Finalidades',
      items: [
        'Crear y administrar tu cuenta, confirmar tu correo y permitirte el acceso a las aplicaciones que contrates o uses.',
        'Prestar los servicios de cada aplicación, incluido, en SHOTRA, mostrar tu perfil y propuestas a la contraparte y conectar servicios cercanos.',
        'Gestionar contratos, facturación, cobro de planes y comisiones, y el recaudo de cartera.',
        'Enviarte notificaciones operativas (verificación, facturas, vencimientos, cambios del servicio).',
        'Atender peticiones, quejas y reclamos; prevenir fraude y proteger la seguridad de la plataforma.',
        'Cumplir obligaciones legales, contables y tributarias, y requerimientos de autoridades.',
        'Elaborar estadísticas internas para mejorar las aplicaciones. El envío de publicidad requiere una autorización adicional y separada.',
      ],
    },
    {
      heading: '4. Con quién se comparten',
      items: [
        'Con otros usuarios, en lo necesario para cada servicio (por ejemplo, tu perfil con la contraparte en SHOTRA, o el negocio que te registró como usuario o cliente en InOut).',
        'Con proveedores que nos prestan servicios de nube, correo electrónico y almacenamiento de imágenes, que actúan como encargados.',
        'Con autoridades, cuando la ley lo exija.',
      ],
    },
    {
      heading: '5. Tus derechos',
      items: [
        'Conocer, actualizar y rectificar tus datos.',
        'Solicitar prueba de esta autorización.',
        'Ser informado sobre el uso que se ha dado a tus datos.',
        'Revocar la autorización y/o pedir la supresión de tus datos cuando no exista un deber legal o contractual de conservarlos.',
        'Acceder gratuitamente a tus datos.',
        'Presentar quejas ante la Superintendencia de Industria y Comercio.',
      ],
    },
    {
      heading: '6. Cómo ejercerlos',
      paragraphs: [
        `Escríbenos a ${CONTACT_EMAIL} indicando tu nombre, documento, correo de la cuenta y tu solicitud. Las consultas se atienden en máximo 10 días hábiles (prorrogables 5) y los reclamos en máximo 15 días hábiles (prorrogables 8), conforme a los artículos 14 y 15 de la Ley 1581 de 2012.`,
      ],
    },
    {
      heading: '7. Almacenamiento, transmisión y seguridad',
      paragraphs: [
        'Los datos se almacenan en infraestructura de nube ubicada fuera de Colombia (Estados Unidos). Al autorizar, aceptas esa transmisión internacional a nuestros proveedores, que solo los tratan para las finalidades descritas y con medidas de seguridad técnicas y administrativas razonables.',
      ],
    },
    {
      heading: '8. Vigencia',
      paragraphs: [
        'Tratamos los datos mientras tengas una cuenta activa y durante el tiempo necesario para cumplir las finalidades y los deberes legales de conservación. Esta autorización queda registrada con su versión, fecha, IP y navegador como prueba.',
      ],
    },
    {
      heading: '9. Declaración',
      paragraphs: [
        'Declaro que leí y comprendí esta autorización, que la información que suministro es veraz, y que autorizo de manera previa, expresa e informada a CycloNet S.A.S. para tratar mis datos personales conforme a lo aquí descrito.',
      ],
    },
  ],
};

export function legalDocument(key: string | null): LegalDocument | null {
  if (key === 'terminos') return MAGENTA_TERMS;
  if (key === 'datos') return CYCLONET_HABEAS_DATA;
  return null;
}
