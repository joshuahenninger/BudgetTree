// The app in Spanish. See en.ts for what the marks mean.
// GitHub's own pages are only in English, so the names of its buttons stay in English here.
import type { Text } from './en.ts';

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

export const es: Text = {
	language: 'Idioma',

	save: 'Guardar',
	cancel: 'Cancelar',
	add: 'Agregar',
	delete: 'Eliminar',
	tryAgain: 'Intentar de nuevo',
	privacy: 'Privacidad',
	backToYourBudget: 'Volver a tu presupuesto',
	useNewKey: 'Usar una clave nueva',
	deviceName: 'Nombre del dispositivo',
	disconnect: 'Desconectar',
	aiAgents: 'Agentes de IA',

	income: 'Ingresos',
	planned: 'Planeado',
	received: 'Recibido',
	spent: 'Gastado',
	left: 'Queda',

	unknown: 'Sin categoría',
	needCategory: (count) => (count === 1 ? '1 transacción necesita una categoría' : `${count} transacciones necesitan una categoría`),

	opening: {
		opening: 'Abriendo tu presupuesto…',
		failed: 'Tu presupuesto no se abrió',
	},

	confirmDisconnect: (waiting) => {
		const loss =
			waiting === 0
				? 'Tu presupuesto se queda en GitHub.'
				: waiting === 1
					? 'Hay un cambio que todavía no está en GitHub, y al desconectar se borra.'
					: `Hay ${waiting} cambios que todavía no están en GitHub, y al desconectar se borran.`;
		return `¿Desconectar este dispositivo? ${loss} Vas a necesitar una clave para volver a conectarlo.`;
	},

	backup: {
		offline: 'Sin conexión',
		offlineSaved: 'Sin conexión. Guardado en este dispositivo',
		cantCheck: 'No se puede consultar GitHub',
		savedToGitHub: 'Guardado en GitHub',
		saving: 'Guardando…',
		savedHere: 'Guardado en este dispositivo',
		stillSafe: 'Tus últimos cambios están a salvo en este dispositivo, pero todavía no están en GitHub.',
	},

	budget: {
		sample: '**Este es un presupuesto de ejemplo.** Prueba lo que quieras. Tus cambios se quedan en este navegador.',
		startYourOwn: 'Crear tu propio presupuesto',
		connectExisting: 'Conectar un presupuesto que ya tienes',
		resetSample: 'Restablecer el ejemplo',
		settings: 'Configuración',
		month: 'Mes',
		previousMonth: 'Mes anterior',
		nextMonth: 'Mes siguiente',
		leftToBudget: 'Por asignar',
		overIncome: 'Es más que tus ingresos.',
		giveItAJob: 'Dale un uso a este dinero.',
		allHasAJob: 'Todo tu dinero tiene un uso.',
		startWithIncome: 'Empieza con los ingresos que esperas.',
		fromLastMonth: (amount) => `Incluye ${amount} del mes anterior.`,
		amountsAreIn: (currency) => `Moneda: ${currency}. [Cambiar](settings)`,
		notStarted: (month, before) => `${capital(month)} todavía no ha empezado. Comienza con una copia de tu plan de ${before}, y tú cambias lo que sea distinto.`,
		start: (month) => `Empezar ${month}`,
		planFromSpending: (month) => `Planear según lo que gastaste en ${month}`,
		archived: (count) => `Archivo (${count})`,
		undo: 'Deshacer',
		views: 'Vistas',
		budget: 'Presupuesto',
		addTransaction: 'Agregar transacción',
		plusAdd: '+ Agregar',
		transactions: 'Transacciones',
		thisDevice: 'Este dispositivo',
	},

	notices: {
		saved: 'Guardado',
		received: (name, amount) => `${name}: ${amount} recibido`,
		left: (name, amount) => `${name}: queda ${amount}`,
		planned: (name, amount) => `${name}: ${amount} planeado`,
		plannedMonth: (month) => `El plan de ${month} ahora sigue lo que gastaste`,
		planIsBack: (month) => `Se recuperó el plan anterior de ${month}`,
		inMonth: (message, month) => `${message} en ${month}`,
		deleted: (payee, amount) => `Se eliminó ${payee} ${amount}`,
		isBack: (payee) => `Se recuperó ${payee}`,
	},

	plan: {
		plannedFor: (name) => `Planeado para ${name}`,
		matchSpent: (amount) => `Igualar a lo gastado: ${amount}`,
		amountHelp: (example) => `Escribe un monto, como ${example}`,
		archivedIncome: 'archivado',
		extra: (amount) => `${amount} de más`,
		short: (amount) => `${amount} de menos`,
		archivedCategory: 'archivada',
		carriedIn: (amount) => `de antes: ${amount}`,
		movedBack: (amount) => `devuelto: ${amount}`,
		addIncome: 'Agregar ingreso',
		addCategory: 'Agregar categoría',
		addGroup: 'Agregar grupo',
		other: 'Otras',
	},

	move: {
		move: 'Mover',
		place: (place, count) => `${place} de ${count}`,
		up: 'Subir',
		down: 'Bajar',
		done: 'Listo',
	},

	item: {
		newIncome: 'Ingreso nuevo',
		newGroup: 'Grupo nuevo',
		newCategory: 'Categoría nueva',
		moveUpOrDown: 'Subir o bajar',
		name: 'Nombre',
		incomeHelp: 'Agrega uno por cada pago que esperas, o por otro dinero que recibes. Cuenta como planeado hasta que registras lo que llegó.',
		group: 'Grupo',
		chooseGroup: 'Elige un grupo',
		savedBefore: (month) => `Ya ahorrado antes de ${month}`,
		moveBack: (month) => `Devolver a tu presupuesto en ${month}`,
		moveBackHelp: (most) => `Hasta ${most}. Se suma a Por asignar, para que le des otro uso.`,
		archive: 'Archivar',
		bringBack: 'Recuperar',
		archiveHelp: 'Al archivar, deja de aparecer en los meses nuevos. Los meses que ya lo usaron no cambian.',
		archiveCategoryHelp: 'Al archivar, deja de aparecer en los meses nuevos cuando su saldo es cero. Los meses que ya la usaron no cambian.',
		groupInUse: 'Para eliminar este grupo, primero pasa sus categorías a otro.',
	},

	transaction: {
		new: 'Transacción nueva',
		amount: 'Monto',
		direction: 'Si el dinero salió o entró',
		payee: 'Comercio o persona',
		usedPayees: 'Comercios y personas que ya usaste',
		category: 'Categoría',
		chooseCategory: 'Elige una categoría',
		plusCategory: '+ Categoría nueva',
		plusIncome: '+ Ingreso nuevo',
		searchCategories: 'Buscar categorías',
		expecting: (amount) => `se espera ${amount}`,
		date: 'Fecha',
		account: 'Cuenta',
		note: 'Nota (opcional)',
		needsAmount: (example) => `Escribe un monto, como ${example}`,
		needsPayee: 'Escribe a quién le pagaste.',
		needsPayer: 'Escribe quién te pagó.',
		needsCategory: 'Elige una categoría, o Sin categoría.',
		needsDate: 'Elige una fecha.',
		enteredOn: (device) => `Registrado en ${device}.`,
	},

	list: {
		left: (amount) => `Queda ${amount}`,
		received: (amount) => `${amount} recibido`,
		edit: 'Editar',
		import: 'Importar',
		searchLabel: 'Buscar en este mes',
		search: (month) => `Buscar en ${month}`,
		searchThese: 'Buscar en estas transacciones',
		noMatch: (month) => `Nada coincide en ${month}.`,
		noneMatch: 'Ninguna coincide.',
		allSorted: 'Todas las transacciones tienen categoría.',
		empty: (month) => `Todavía no hay transacciones en ${month}.`,
		emptyFor: (name, month) => `Todavía no hay transacciones de ${name} en ${month}.`,
	},

	spending: {
		title: 'En qué se fue tu dinero',
		open: 'Ver en qué se fue',
		moreIn: (amount) => `Entraron ${amount} más de lo que salió.`,
		moreOut: (amount) => `Salieron ${amount} más de lo que entró.`,
		even: 'Entró lo mismo que salió.',
		empty: (month) => `Todavía no hay gastos en ${month}.`,
		purchases: (count) => (count === 0 ? 'Solo reembolsos' : count === 1 ? '1 compra' : `${count} compras`),
		seeTransactions: 'Ver estas transacciones',
		planTitle: (month) => `Usar esto como tu plan de ${month}`,
		planHelp: (month) => `${capital(month)} recibe estos montos, y tú cambias los que quieras que sean distintos. Las categorías en las que no gastaste nada conservan su plan. Los ingresos sin plan reciben lo que llegó.`,
		notOver: (month) => `${capital(month)} no ha terminado, así que estos montos todavía pueden subir.`,
		unknownLeftOut: 'Lo que está en Sin categoría no entra en el plan hasta que le [des una categoría](unknown).',
		startFresh: (month) => `Empezar de cero en ${month}`,
		startFreshHelp: 'No pasa nada de lo anterior, ni lo que gastaste de más ni lo que quedó en una categoría. Si tienes ahorros, regístralos después en su categoría.',
		plan: (month) => `Planear ${month}`,
	},

	rules: {
		ask: (payee) => `¿Recordar esto para ${payee}?`,
		always: (amount, category) => `${amount} siempre va en ${category}`,
		both: 'Las dos',
		others: (category) => `Los demás montos van en ${category}`,
		othersAsk: 'Tú eliges la categoría de los demás montos',
		none: 'No guardar una regla',
		askChange: (payee) => `¿Cambiar la regla de ${payee}?`,
		current: (amount, category) => `Tu regla dice que ${amount} va en ${category}.`,
		once: 'Solo esta vez',
		new: 'Regla nueva',
		replaces: (amount, category) => `Ya tienes una regla que dice que ${amount} va en ${category}. Al guardar, esta la reemplaza.`,
		moveToo: (count, category) => (count === 1 ? `Pasar también a ${category} 1 transacción de este mes que coincide` : `Pasar también a ${category} ${count} transacciones de este mes que coinciden`),
		moved: (count, category) => (count === 1 ? `Se pasó 1 transacción a ${category}.` : `Se pasaron ${count} transacciones a ${category}.`),
	},

	import: {
		title: 'Importar de tu banco',
		back: 'Volver a tus transacciones',
		step1: 'En [chase.com](chase) o [capitalone.com](capitalOne), abre una cuenta y elige el botón para descargar los movimientos.',
		step2: 'Elige **CSV** como tipo de archivo, luego las fechas, y descárgalo. No importa si repites fechas que ya importaste, porque nada se agrega dos veces.',
		step3: 'Elige ese archivo aquí y di de qué cuenta es. Luego revisa las transacciones antes de agregarlas.',
		choose: 'Elegir un archivo',
		another: 'Elegir otro archivo',
		computer: 'Tal vez necesites una computadora para esto, porque es posible que la app de tu banco para el teléfono no ofrezca el archivo.',
		stays: 'El archivo se queda en este dispositivo. Tu presupuesto guarda la fecha, el monto y la descripción del banco de cada transacción, y el nombre que le des a la cuenta.',

		unknownFormat: 'Este no es un archivo CSV con los movimientos de una cuenta de Chase o Capital One, ni con pedidos de Amazon.',
		badRow: (row) => `BudgetTree no puede leer la fecha o el monto de la fila ${row} de este archivo, así que no importó nada.`,

		accounts: 'Tus cuentas',
		accountsHelp: 'Si le cambias el nombre a una cuenta, se conserva todo lo que importaste de ella.',
		accountName: 'Nombre de la cuenta',
		whichAccount: '¿De qué cuenta es este archivo?',
		chooseAccount: 'Elige una cuenta',
		newAccount: 'Una cuenta nueva',
		nameAccount: 'Ponle nombre a esta cuenta',
		accountExample: 'Por ejemplo, Chase corriente',
		nameTaken: 'Ya tienes una cuenta con este nombre.',
		needsName: 'Ponle nombre a la cuenta',
		elsewhere: (count, account) => `${count === 1 ? '1 de estas ya está' : `${count} de estas ya están`} en ${account}. Si el archivo es de ${account}, elígela, para que nada se agregue dos veces.`,

		inFile: (count, file) => `${file} tiene ${count === 1 ? '1 transacción' : `${count} transacciones`}.`,
		already: (count) => (count === 1 ? '1 ya se había importado.' : `${count} ya se habían importado.`),
		pending: (count) => (count === 1 ? '1 sigue pendiente, así que vendrá en otro archivo más adelante.' : `${count} siguen pendientes, así que vendrán en otro archivo más adelante.`),
		early: (count) => (count === 1 ? '1 es de antes de que empezara tu presupuesto.' : `${count} son de antes de que empezara tu presupuesto.`),
		nothingNew: 'No trae nada nuevo.',

		toReview: (count) => `Por revisar (${count})`,
		restToUnknown: (count) => `Pasar ${count} a Sin categoría`,
		entered: (count) => `Ya registraste estas (${count})`,
		enteredHelp: 'Conservan el nombre, la fecha y la categoría que les diste.',
		leftOut: (count) => `Omitidas (${count})`,
		leftOutHelp: 'Son pagos de la tarjeta, o se parecen a otras que ya omitiste. Para agregar una, elígele una categoría.',

		youEntered: (purchase, day) => `Registraste ${purchase} el ${day}.`,
		changesTo: (amount) => `Si es la misma compra, ese monto cambia a ${amount}.`,
		alike: (count) => `${count} se ven iguales en este archivo. Cada una es una compra distinta.`,
		same: (purchase) => `La misma que ${purchase}`,
		leaveOut: 'Omitir',
		addNote: 'Agregar una nota',

		undecided: (count) => (count === 1 ? 'Falta decidir 1' : `Falta decidir ${count}`),
		add: (count) => `Agregar ${count}`,
		added: (count) => (count === 1 ? 'Se agregó 1 transacción.' : `Se agregaron ${count} transacciones.`),
	},

	orders: {
		title: 'Lo que compraste en Amazon',
		help: 'Tu banco muestra solo lo que cobró Amazon. Amazon puede enviarte un archivo con lo que había en cada pedido. [Pídele tus datos a Amazon](amazon) y elige tus pedidos. Cuando el archivo esté listo, elige aquí el que se llama **Order History.csv**. Puedes importarlo antes o después del archivo de tu banco.',
		stays: 'El archivo se queda en este dispositivo. Tu presupuesto guarda el nombre, el precio, la fecha de envío y el número de pedido de cada artículo. Nunca guarda las direcciones ni los mensajes de regalo.',
		saved: (count) => (count === 1 ? 'Se guardó 1 artículo de Amazon.' : `Se guardaron ${count} artículos de Amazon.`),
		nothingNew: 'Este archivo no trae nada nuevo.',
		waiting: (count) =>
			count === 1
				? '1 todavía no tiene un cargo que coincida, así que no cambia tu presupuesto. Si lo pagaste con puntos o con una tarjeta de regalo, se queda así.'
				: `${count} todavía no tienen un cargo que coincida, así que no cambian tu presupuesto. Los que pagaste con puntos o con una tarjeta de regalo se quedan así.`,
		inCharge: (names) => `Con esto se pagó ${names}. Puedes clasificarlo después de agregarlo.`,
		toSort: (count) => `Cargos de Amazon por clasificar (${count})`,
		toSortHelp: 'Elige una categoría para cada artículo. Un cargo con más de una categoría se convierte en una transacción por cada una.',
		save: (count) => (count ? `Clasificar ${count}` : 'Clasificar'),
		sorted: (count) => (count === 1 ? 'Se clasificó 1 cargo.' : `Se clasificaron ${count} cargos.`),
	},

	connect: {
		backToSample: 'Volver al ejemplo',
		tagline: 'Dale un uso a todo tu dinero.',
		newKeyFor: (repo) => `Dale a este dispositivo una clave nueva para **${repo}**. Tu presupuesto queda como está, y también los cambios que todavía no están en GitHub.`,
		intro:
			'Tu presupuesto vive en un repositorio privado, que es una carpeta en tu propia cuenta gratuita de GitHub. BudgetTree no tiene servidor, así que solo lo pueden ver tú y las personas con quienes compartas ese repositorio. Empieza con categorías comunes y sin montos, y no se copia nada del ejemplo.',
		introExisting:
			'Esto abre el presupuesto que ya tienes, con todo lo que se guardó en GitHub. No se le agrega nada del ejemplo.',
		savedKey: 'Si guardaste tu clave en un administrador de contraseñas, toca la dirección en el paso 1 y elígela ahí. Se completan la dirección y la clave. Revisa el nombre del dispositivo y conecta. Si no la guardaste, sigue los pasos para crear una clave nueva.',
		iphoneFirst:
			'**Agrega BudgetTree a tu pantalla de inicio antes de conectarlo.** Toca Compartir y luego **Agregar a Inicio** (en España, **Añadir a pantalla de inicio**), y conéctalo en la app que aparece. Apple guarda la clave de esa app aparte de la de tu navegador, y el navegador puede olvidar una clave después de más o menos una semana sin visitas.',

		repoTitle: 'Crea un lugar para tu presupuesto',
		repoSteps:
			'[Crea un repositorio privado en GitHub](newRepo). La página de GitHub está en inglés. Déjalo en **Private** y elige **Create repository**. Luego pega aquí su dirección. Si ya tienes un presupuesto, [conéctalo](existing).',
		repoTitleExisting: 'Encuentra tu presupuesto',
		repoStepsExisting: '[Abre tu lista de repositorios en GitHub](yourRepos) y elige el privado que tiene tu presupuesto. Se llama budgettree-data, a menos que le hayas puesto otro nombre. Copia su dirección y pégala aquí.',
		repoAddress: 'Dirección de tu repositorio',
		repoExample: 'github.com/tunombre/budgettree-data',

		deviceTitle: 'Ponle nombre a este dispositivo',
		deviceHelp: 'Si compartes tu presupuesto, el nombre muestra quién registró cada compra.',

		keyTitle: 'Crea una clave para este dispositivo',
		keyHelp: 'La clave abre solo el repositorio de tu presupuesto. BudgetTree la guarda en este dispositivo y la envía solo a GitHub.',
		keySteps: '[Crea una clave en GitHub](newKey). La página está en inglés y casi todo ya está completado. Te faltan tres cosas:',
		keyNeedsRepo: 'Escribe la dirección de tu repositorio en el paso 1 para ver el enlace.',
		keyStep1: 'En **Repository access**, elige **Only select repositories** y selecciona el repositorio de tu presupuesto.',
		keyStep2: 'En **Permissions**, revisa que **Contents** diga **Read and write**.',
		keyStep3: 'Elige **Generate token** y copia la clave. GitHub la muestra una sola vez.',
		yourKey: 'Tu clave',
		saveKey: 'Si tu navegador te ofrece guardarla como contraseña, puedes aceptar. Así podrá completar la dirección y la clave la próxima vez que conectes.',
		keepData: 'Si tu navegador tiene un botón o un ajuste que borra los datos de los sitios, haz una excepción para este. Al borrarlos se eliminan tu clave y los cambios que todavía no están en GitHub.',

		connect: 'Conectar',
		connecting: 'Conectando…',
		moreDevices:
			'Si puedes, crea una clave distinta para cada dispositivo. Para quitarle el acceso a uno, elimina su clave en GitHub. Eso también se lo quita a cualquier otro dispositivo que use la misma clave. Tu pareja no necesita una cuenta de GitHub. Crea una segunda clave en la tuya y pégala en su dispositivo.',

		notARepo: 'Eso no parece la dirección de un repositorio. Debe verse así: github.com/tunombre/budgettree-data',
		notAKey: 'Eso no parece una clave de GitHub. Debe empezar con github_pat_',
		opensEverything: 'Ese tipo de clave abre todos tus repositorios. Usa el enlace de arriba para crear una que abra solo tu presupuesto.',
		keyDescription: 'Permite que BudgetTree lea y guarde tu presupuesto en este dispositivo.',
	},

	devices: {
		androidPhone: 'Teléfono Android',
		androidTablet: 'Tableta Android',
		windows: 'Computadora Windows',
		other: 'Computadora',
	},

	settings: {
		settings: 'Configuración',
		thisDevice: 'Este dispositivo',
		deviceHelp: 'Las transacciones nuevas muestran este nombre. Las que ya registraste conservan el anterior.',
		currency: 'Moneda',
		currencyLabel: 'Moneda de este presupuesto',
		currencyHelp: 'Todas las personas que usan este presupuesto ven la misma moneda. Cambiarla no convierte tus montos.',
		currencyLimit: 'Tu presupuesto ya tiene montos, así que la lista no incluye las monedas con otra cantidad de decimales.',
		freshStart: 'Empezar de cero',
		freshStartHelp: (month) => `Tu presupuesto empieza de cero en ${month}. No pasa nada de lo anterior.`,
		carryAgain: 'Volver a pasar todo al mes siguiente',
		rules: 'Reglas para montos exactos',
		rulesHelp: 'Las transacciones nuevas con estos montos reciben estas categorías. Los demás montos reciben la categoría de siempre. Las transacciones anteriores se quedan donde están, a menos que elijas pasar las de este mes al guardar una regla.',
		addRule: 'Agregar regla',
		backup: 'Copia de seguridad',
		backupStatus: (status, repo) => `**${status}**. Tu presupuesto está en [${repo}](repo).`,
		backUpNow: 'Guardar en GitHub ahora',
		homeScreen: 'Pantalla de inicio',
		homeScreenIphone:
			'Toca Compartir y luego **Agregar a Inicio** (en España, **Añadir a pantalla de inicio**). La app de la pantalla de inicio necesita su propia clave, porque Apple guarda sus datos aparte de los de Safari. Después usa la app, porque Safari olvida una clave después de más o menos una semana sin visitas.',
		homeScreenOther:
			'Abre el menú de tu navegador y elige **Instalar** o **Agregar a la pantalla principal**. Así BudgetTree se abre como una app, incluso sin señal.',
		agents:
			'Tu presupuesto son archivos simples, así que un agente como Claude Code o Codex puede responder preguntas sobre él y registrar compras a partir de un estado de cuenta. Copia tu repositorio a tu computadora con este comando y luego abre la carpeta en tu agente. Las reglas que necesita ya están ahí.',
		copy: 'Copiar',
		copied: 'Copiado',
		agentsPrivacy: 'El agente usa tu propia sesión de GitHub, nunca la clave de este dispositivo. Lo que lee llega a la empresa que lo opera.',
		disconnectHelp:
			'Esto elimina de este dispositivo la clave y la copia de tu presupuesto. El presupuesto se queda en GitHub. Para asegurarte de que nadie vuelva a usar la clave, elimínala también en GitHub.',
		yourKeys: 'Tus claves en GitHub',
	},

	privacyPage: {
		back: 'Volver al presupuesto',
		intro: 'BudgetTree no tiene servidor ni cuentas. Nunca recibimos tu presupuesto, tu clave ni nada sobre cómo usas la app.',
		whereTitle: 'Dónde está tu presupuesto',
		where:
			'Tu presupuesto está en un repositorio privado en tu propia cuenta de GitHub, con una copia en este navegador. Cualquier persona que pueda abrir ese repositorio puede leerlo. Los archivos no tienen más cifrado que el de GitHub, así que nunca escribas números de cuenta ni contraseñas.',
		history: 'GitHub guarda el historial de todos los cambios. Una transacción que eliminas sale del presupuesto, pero se queda en ese historial.',
		bankFiles:
			'Cuando importas un archivo de un banco, la página lo lee en tu dispositivo y nunca envía el archivo a ningún lado. Tu presupuesto guarda la fecha, el monto y la descripción del banco de cada transacción, y el nombre que le diste a la cuenta. Así sabe que no debe agregar una dos veces.',
		orderFiles:
			'Un archivo de pedidos de Amazon también se queda en tu dispositivo. Tu presupuesto guarda el nombre, el precio, la fecha de envío y el número de pedido de cada artículo, y nada más del archivo.',
		keyTitle: 'Tu clave',
		key: 'La clave abre solo el repositorio que elegiste. BudgetTree la guarda en este navegador y la envía a GitHub y a ningún otro lugar. Si la guardas en un administrador de contraseñas, ahí queda otra copia, que puede llegar a tus otros dispositivos. Si pierdes un dispositivo, elimina su clave en GitHub y ese dispositivo ya no podrá abrir el repositorio. Es posible que todavía muestre la copia que tiene.',
		contactsTitle: 'Con qué se comunica esta página',
		contacts:
			'La página solo puede comunicarse con su propia dirección y con GitHub. No tiene anuncios, ni análisis de uso, ni código de otros sitios. GitHub aloja la página y ve las visitas, como cualquier servicio de alojamiento web. Eso lo cubre la [declaración de privacidad de GitHub](github).',
		sharedStorage:
			'Todas las páginas de joshuahenninger.github.io comparten el mismo almacenamiento del navegador, así que otra página publicada ahí podría leer lo que BudgetTree guarda en este navegador. También puedes usar tu propia copia a partir del [código fuente](source).',
		agents: 'BudgetTree nunca envía tu presupuesto a un servicio de IA. Si abres tu presupuesto con un agente, lo que lee llega a la empresa que lo opera.',
	},

	problems: {
		offline: 'No se puede conectar con GitHub. Revisa tu conexión e intenta de nuevo.',
		badKey: 'GitHub no aceptó tu clave. Puede que haya vencido o que se haya eliminado.',
		busy: 'GitHub nos pide ir más despacio. Espera unos minutos e intenta de nuevo.',
		noAccess: (repo) => `Tu clave no puede abrir ${repo}. Revisa la dirección, y revisa que la clave incluya ese repositorio.`,
		readOnly: (repo) => `Tu clave puede abrir ${repo}, pero no puede guardar ahí. En GitHub, cambia el permiso Contents de la clave a Read and write.`,
		github: (status) => `GitHub respondió con un error (${status}). Intenta de nuevo en un minuto.`,
		publicRepo: (repo) => `${repo} es público, así que cualquiera podría leer tu presupuesto. Primero hazlo privado en GitHub.`,
		changedElsewhere: 'Tu presupuesto cambió en otro dispositivo.',
		budgetGone: (repo) => `GitHub ya no muestra un presupuesto en ${repo}. Revisa que el repositorio siga ahí y que tu clave lo incluya.`,
		otherFiles: (repo) => `${repo} ya tiene otros archivos, y ninguno es un presupuesto. Crea un repositorio privado nuevo solo para tu presupuesto.`,
		noBudget: (repo) => `No hay ningún presupuesto en ${repo}, así que no se cambió nada. Revisa que hayas elegido el repositorio correcto.`,
		badFile: (mistake) => `Hay un problema en ${mistake}.`,
		unexpected: (message) => `Algo salió mal: ${message}`,
	},

	starter: {
		income: ['Sueldo 1', 'Sueldo 2'],
		groups: [
			{ name: 'Donaciones', categories: ['Iglesia', 'Obras benéficas'] },
			{ name: 'Vivienda', categories: ['Alquiler o hipoteca', 'Servicios', 'Teléfono e internet'] },
			{ name: 'Comida', categories: ['Supermercado', 'Restaurantes'] },
			{ name: 'Transporte', categories: ['Gasolina', 'Seguro', 'Reparaciones'] },
			{ name: 'Gastos personales', categories: ['Ropa', 'Salud', 'Gustos'] },
			{ name: 'Ahorros', categories: ['Fondo de emergencia', 'Navidad'] },
		],
	},

	sample: {
		paycheck1: 'Sueldo 1',
		paycheck2: 'Sueldo 2',
		giving: 'Donaciones',
		housing: 'Vivienda',
		food: 'Comida',
		savingUp: 'Ahorros',
		tithe: 'Diezmo',
		rent: 'Alquiler',
		utilities: 'Servicios',
		groceries: 'Supermercado',
		eatingOut: 'Restaurantes',
		christmas: 'Navidad',
		carRepairs: 'Reparaciones del auto',
		employer: 'Clínica Dental Norte',
		landlord: 'Apartamentos Arce',
		church: 'Iglesia',
		market: 'Mercado La Esquina',
		power: 'Luz de la Ciudad',
		tacos: 'Taquería',
		pizza: 'Pizzería',
		toys: 'Juguetería',
		laptop: 'Computadora',
		samsPhone: 'Teléfono de Sam',
		alexsPhone: 'Teléfono de Alex',
	},
};
