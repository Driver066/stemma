import { mountWindow } from './mountWindow'
import { PrintView } from './print/PrintView'

const params = new URLSearchParams(location.hash.slice(1))
mountWindow(<PrintView path={params.get('print') ?? ''} options={params.get('options')} />)
