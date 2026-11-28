// Contenido en un solo idioma para el estudiante (2026-11-28, pedido del docente): con ES todo lo que se le explica
// va en español y con EN todo en inglés, sin mensajes repetidos en los dos idiomas.
// - Instrucción de la actividad: los datos la traen en inglés; aquí está su versión en español.
// - Cuadros "Recuerda" de la explicación: los datos los traen en español; aquí está su versión en inglés.
// Si una frase no está en la lista (la escribió el docente o la IA), se usa la general del tipo de actividad.

// Instrucción general por tipo (si la actividad no trae una propia, o no hay traducción de la suya).
export const CONSIGNA = {
  en: {
    quiz: 'Choose the correct answer.', matching: 'Match the words.', fill: 'Complete the sentences.', reorder: 'Put the words in order.',
    classify: 'Put each word in the correct group.', memory: 'Find the pairs.', reading: 'Read the text and answer the questions.',
    listening: 'Listen and answer the questions.', dictation: 'Listen and write what you hear.', wordsearch: 'Find the words.',
    hangman: 'Guess the word.', crossword: 'Complete the crossword.', anagram: 'Put the letters in order.',
    diagram: 'Drag the labels to the picture.', random: '',
  },
  es: {
    quiz: 'Elige la respuesta correcta.', matching: 'Une las palabras.', fill: 'Completa las oraciones.', reorder: 'Ordena las palabras.',
    classify: 'Pon cada palabra en el grupo correcto.', memory: 'Encuentra las parejas.', reading: 'Lee el texto y responde las preguntas.',
    listening: 'Escucha y responde las preguntas.', dictation: 'Escucha y escribe lo que oyes.', wordsearch: 'Encuentra las palabras.',
    hangman: 'Adivina la palabra.', crossword: 'Completa el crucigrama.', anagram: 'Ordena las letras.',
    diagram: 'Arrastra las etiquetas a la imagen.', random: '',
  },
};

// Instrucciones de las actividades (inglés → español).
const INSTRUCCION_ES = {
  'Put the words in the correct order.': 'Ordena las palabras.',
  'Choose the correct answer.': 'Elige la respuesta correcta.',
  'Write the missing word. Use the clue in parentheses.': 'Escribe la palabra que falta. Usa la pista entre paréntesis.',
  'Listen to the conversation and answer the questions.': 'Escucha la conversación y responde las preguntas.',
  'Read the text and answer the questions.': 'Lee el texto y responde las preguntas.',
  'Match each word with its definition.': 'Une cada palabra con su definición.',
  'Put each action in the correct type of bullying.': 'Pon cada acción en el tipo de acoso que corresponde.',
  'Find each picture with its word.': 'Encuentra cada imagen con su palabra.',
  'Read the story and answer the questions.': 'Lee la historia y responde las preguntas.',
  'Listen and write what you hear.': 'Escucha y escribe lo que oyes.',
  'Find the ingredients in the puzzle.': 'Encuentra los ingredientes en la sopa de letras.',
  'Read the clue and guess the word.': 'Lee la pista y adivina la palabra.',
  'Read the clues and complete the crossword.': 'Lee las pistas y completa el crucigrama.',
  'Put the letters in order to make the word.': 'Ordena las letras para formar la palabra.',
  'Drag each word to the correct food on the shelf.': 'Arrastra cada palabra a la comida que corresponde en el estante.',
  'Take a card and answer the question.': 'Toma una tarjeta y responde la pregunta.',
  'Choose the correct passive sentence.': 'Elige la oración correcta en voz pasiva.',
  'Write the verb in the passive. Use the clue in parentheses.': 'Escribe el verbo en voz pasiva. Usa la pista entre paréntesis.',
  'Match each adjective with its adverb.': 'Une cada adjetivo con su adverbio.',
  'Write the adverb. Use the adjective in parentheses.': 'Escribe el adverbio. Usa el adjetivo entre paréntesis.',
  'Read the clue and guess the adverb.': 'Lee la pista y adivina el adverbio.',
  'Match each country with its nationality.': 'Une cada país con su nacionalidad.',
  'Put each object in the correct room.': 'Pon cada objeto en la habitación que corresponde.',
  'Find the clothes in the puzzle.': 'Encuentra la ropa en la sopa de letras.',
  'Put each word in the correct group.': 'Pon cada palabra en el grupo correcto.',
  'Match each subject with what you do in it.': 'Une cada materia con lo que haces en ella.',
  // Las generales del tipo (por si una actividad trae una igual)
  'Match the words.': 'Une las palabras.', 'Complete the sentences.': 'Completa las oraciones.', 'Put the words in order.': 'Ordena las palabras.',
  'Find the pairs.': 'Encuentra las parejas.', 'Listen and answer the questions.': 'Escucha y responde las preguntas.',
  'Find the words.': 'Encuentra las palabras.', 'Guess the word.': 'Adivina la palabra.', 'Complete the crossword.': 'Completa el crucigrama.',
  'Put the letters in order.': 'Ordena las letras.', 'Drag the labels to the picture.': 'Arrastra las etiquetas a la imagen.',
};

// Instrucción de la actividad en el idioma pedido.
export function consignaDe(activity, idioma = 'en') {
  const propia = (activity.instruction || '').trim();
  if (idioma === 'es') return (activity.instructionEs || '').trim() || INSTRUCCION_ES[propia] || CONSIGNA.es[activity.type] || '';
  return propia || CONSIGNA.en[activity.type] || '';
}

// Cuadros "Recuerda" de las explicaciones (español → inglés).
const RECUERDA_EN = {
  'En la pregunta el verbo va primero: **Is she** your cousin?': 'In questions the verb goes first: **Is she** your cousin?',
  'Con las profesiones siempre usamos **a** o **an**.': 'With jobs we always use **a** or **an**.',
  '**his** = de él, **her** = de ella.': '**his** = for a boy or a man, **her** = for a girl or a woman.',
  '**There is / there are** = hay.': '**There is** = one thing. **There are** = two or more things.',
  "En preguntas y negativas con he / she se usa **does / doesn't** + **have**: She doesn't have a laptop.": "In questions and negatives with he / she, use **does / doesn't** + **have**: She doesn't have a laptop.",
  'Lo que no se cuenta no lleva **a / an** ni plural: "some bread", no "a bread".': 'Things you can\'t count don\'t take **a / an** or a plural: "some bread", not "a bread".',
  '**How many** = cuántos. **How much** = cuánto (y también para precios: How much is it?).': '**How many** = for things you can count. **How much** = for things you can\'t count (and for prices: How much is it?).',
  "Con he / she / it el verbo lleva **-s**: she like**s**, he doesn't like.": "With he / she / it the verb takes **-s**: she like**s**, he doesn't like.",
  'El pronombre de objeto va después del verbo: I like **them**.': 'The object pronoun goes after the verb: I like **them**.',
  'Con he / she / it: **-s** (plays), **-es** (watches, goes) o **-ies** (studies).': 'With he / she / it: **-s** (plays), **-es** (watches, goes) or **-ies** (studies).',
  '**never** ya es negativo: "They never eat meat", no "They don\'t never".': '**never** is already negative: "They never eat meat", not "They don\'t never".',
  "También sirve para planes con fecha: I'm visiting my grandma on Saturday.": "We also use it for plans with a date: I'm visiting my grandma on Saturday.",
  'Después de **can** el verbo va sin -s ni -ing: She can dance.': 'After **can** the verb has no -s and no -ing: She can dance.',
  'Después de **at**: sustantivo o verbo con **-ing**.': 'After **at**: a noun or a verb with **-ing**.',
  '**How many** = cuántos (cosas que se cuentan). **How much** = cuánto (cosas que no se cuentan).': '**How many** = for things you can count. **How much** = for things you can\'t count.',
  'Una cosa → **is**. Varias cosas → **are**.': 'One thing → **is**. Two or more things → **are**.',
  '**a few** = unos pocos. **a lot of** = mucho o muchos.': '**a few** = a small number. **a lot of** = a big number or amount.',
  'No decimos "a milk": decimos **a carton of milk** o **a glass of milk**.': 'We don\'t say "a milk": we say **a carton of milk** or **a glass of milk**.',
};
export const recuerdaEn = texto => RECUERDA_EN[texto.trim()] || null;

// Tipo de actividad al inicio del título ("U6 · Crucigrama: musical instruments") → inglés.
export const TIPO_TITULO_EN = {
  'Ordenar': 'Word order', 'Reordenar': 'Word order', 'Completar': 'Fill in', 'Audio': 'Listening', 'Lectura': 'Reading',
  'Emparejar': 'Matching', 'Clasificar': 'Sort', 'Memoria': 'Memory', 'Dictado': 'Dictation', 'Sopa de letras': 'Word search',
  'Ahorcado': 'Hangman', 'Crucigrama': 'Crossword', 'Anagrama': 'Anagram', 'Diagrama': 'Diagram', 'Al azar': 'Random', 'Quiz': 'Quiz',
};
