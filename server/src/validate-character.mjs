import {resolve} from 'node:path';
import {validateDhcPackage} from './dhc-package.mjs';

const directory = process.argv[2];
if (!directory) {
  console.error('Usage: npm run validate-character -- /absolute/path/to/character.dhc');
  process.exitCode = 2;
} else {
  try {
    const result = await validateDhcPackage(resolve(directory));
    console.log(JSON.stringify({valid:true,...result},null,2));
  } catch (error) {
    console.error(JSON.stringify({valid:false,error:error.message,code:error.code || 'VALIDATION_ERROR'},null,2));
    process.exitCode = 1;
  }
}
