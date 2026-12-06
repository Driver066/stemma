import katex from 'katex'
// Chemistry: \ce{2H2 + O2 -> 2H2O} and units with \pu{}. It adds its
// commands to KaTeX's own list, so everything typeset through this module,
// or through KaTeX after it was loaded, knows them.
import 'katex/contrib/mhchem'

/** KaTeX with the commands of mhchem. Import it from here rather than from 'katex'. */
export default katex
